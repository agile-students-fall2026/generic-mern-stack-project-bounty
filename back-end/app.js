import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import multer from 'multer'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import cookieParser from 'cookie-parser'
import mongoose from 'mongoose'
import './db.js'

const app = express()
const mockDataPath = path.join(import.meta.dirname, 'mock', 'mockData.json')
const users = mongoose.model('user')
const profiles = mongoose.model('profile')
const posts = mongoose.model('post')
const conversations = mongoose.model('conversation')
const resolvedPosts = mongoose.model('resolvedPost')
const messages = mongoose.model('message')
const notifications = mongoose.model('notification')

app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser())

// mock data for now, until the database is set up next sprint
app.get('/api/mockData', (req, res) => {
    const data = JSON.parse(fs.readFileSync(mockDataPath, 'utf8'))
    res.json(data)
})

// taken from express lecture notes
// enable file uploads saved to disk in a directory named 'public/uploads'
// creates functions storage.getDestination and storage.getFilename

export const storage = multer.memoryStorage()
const upload = multer({
    storage: storage,
    // creates filename based on current time
    filename: function (req, file, cb) {
        cb(
            null,
            `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`
        )
    },
})

// JWT login: the token is saved in an httpOnly cookie so the browser sends it on every request
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me'

export const createToken = (email) =>
    jwt.sign({ email }, JWT_SECRET, { expiresIn: '1d' })

const sendToken = (res, email) => {
    res.cookie('token', createToken(email), {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000,
    })
}

// only lets the request through if it has a valid token
export const requireAuth = async (req, res, next) => {
    const token = req.cookies?.token
    if (!token) {
        return res.status(401).json({ error: 'You need to be logged in.' })
    }
    try {
        const { email } = jwt.verify(token, JWT_SECRET)
        const user = await users.findOne({ email: email }).populate('profile')
        if (!user) {
            return res.status(401).json({ error: 'You need to be logged in.' })
        }
        req.user = user
        currentUser = user
        next()
    } catch {
        return res
            .status(401)
            .json({ error: 'Your session expired, please log in again.' })
    }
}

// lets the front-end check who is logged in
app.get('/api/account/me', requireAuth, (req, res) => {
    res.json({ email: req.user.email, profile: req.user.profile })
})

//Current session user
let currentUser = null

// lets the tests pretend a user is logged in
export const setCurrentUser = (user) => {
    currentUser = user
}

app.get('/api/posts', async (req, res) => {
    res.json(await posts.find().sort({ _id: -1 }))
})

app.post(
    '/api/posts',
    requireAuth,
    upload.single('image'),
    async (req, res) => {
        const { category, title, desc, date, time, location, bounty } = req.body
        if (!title || !title.trim() || !desc || !desc.trim()) {
            return res
                .status(400)
                .json({ error: 'Title and description are required' })
        }
        const includeBounty = req.body.includeBounty === 'true'
        if (includeBounty && (!bounty || !bounty.trim())) {
            return res
                .status(400)
                .json({ error: 'If including bounty, bounty is required' })
        }
        const newPost = {
            id: crypto.randomUUID(),
            email: req.user.email,
            username: req.user.profile.name,
            pfp: req.user.profile.picture,
            category: category || 'lost',
            title: title.trim(),
            desc: desc.trim(),
            date,
            time,
            location,
            image: req.file
                ? await uploadImage(req.file)
                : req.body.image || null,
            includeBounty,
            bounty: includeBounty ? Number(bounty.trim()) : null,
        }
        // successfully created new post
        res.status(201).json(await posts.create(newPost))
    }
)

app.post(
    '/api/posts/edit',
    requireAuth,
    upload.single('image'),
    async (req, res) => {
        const {
            id,
            email,
            username,
            pfp,
            category,
            title,
            desc,
            date,
            time,
            location,
            bounty,
        } = req.body
        if (!title || !title.trim() || !desc || !desc.trim()) {
            return res
                .status(400)
                .json({ error: 'Title and description are required' })
        }
        const includeBounty = req.body.includeBounty === 'true'
        if (includeBounty && (!bounty || !bounty.trim())) {
            return res
                .status(400)
                .json({ error: 'If including bounty, bounty is required' })
        }
        const existing = await posts.findOne({ id: id })
        if (!existing) {
            return res
                .status(400)
                .json({ error: 'Trying to edit a non existing post' })
        }
        const targetPost = await posts.findOne({ id: id })
        const editedPost = {
            id: targetPost.id,
            email,
            username,
            pfp,
            category: category || 'lost',
            title: title.trim(),
            desc: desc.trim(),
            date,
            time,
            location,
            image: req.file ? await uploadImage(req.file) : targetPost.image,
            includeBounty,
            bounty: includeBounty ? Number(req.body.bounty) : bounty,
        }
        const edit = await posts.findOneAndUpdate(
            { id },
            { $set: editedPost },
            { returnDocument: 'after' }
        )
        await conversations.updateMany(
            { postId: editedPost.id },
            {
                $set: {
                    item: editedPost.title,
                    location: editedPost.location,
                    includeBounty: editedPost.includeBounty,
                    bounty: editedPost.bounty,
                },
            }
        )
        const convos = await conversations.find({ postId: editedPost.id })
        await Promise.all(
            convos.map(async (c) => {
                const convoId = c.id
                const notifs = await notifications.find({
                    path: `/messages/${convoId}`,
                })

                await Promise.all(
                    notifs.map(async (n) => {
                        const text = n.description
                            .slice(n.description.indexOf(':') + 1)
                            .trim()
                        await notifications.updateOne(
                            { _id: n._id },
                            {
                                $set: {
                                    description:
                                        `About ${editedPost.title}: ` + text,
                                },
                            }
                        )
                    })
                )
            })
        )
        res.status(201).json(edit)
    }
)

// used to resolve posts, i.e. delete from back-end... should also be used in the
// delete for edit posts
app.delete('/api/posts/:id', requireAuth, async (req, res) => {
    const id = req.params.id
    const existing = await posts.findOne({ id: id })

    if (!existing) {
        return res.status(404).json({ error: 'Post id not found' })
    }
    if (existing.email !== req.user.email) {
        return res
            .status(403)
            .json({ error: 'Users can only delete posts that belong to them' })
    }
    await posts.deleteOne({ id: id })
    res.status(200).json({ message: 'success delete' })
})

app.get('/api/posts/resolved', requireAuth, async (req, res) => {
    // only your own resolved posts, newest first
    const history = await resolvedPosts
        .find({ email: req.user.email })
        .sort({ _id: -1 })
        .select('-_id -__v')
        .lean()
    res.json(history)
})

app.post('/api/posts/resolved', requireAuth, async (req, res) => {
    const { title, category, location, date } = req.body
    if (!title || !category) {
        return res
            .status(400)
            .json({ error: 'Title and category are required' })
    }
    const post = {
        email: req.user.email,
        title,
        category,
        location: location || '',
        date: date || '',
    }
    await resolvedPosts.create(post)
    res.status(201).json(post)
})

//Use for images
const getBucket = () => {
    return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: 'uploads',
    })
}

const uploadImage = async (file) => {
    if (!file) {
        return null
    }
    const bucket = getBucket()
    return new Promise((resolve, reject) => {
        const stream = bucket.openUploadStream(file.originalname, {
            metadata: {
                contentType: file.mimetype,
            },
        })
        stream.on('error', reject)
        stream.on('finish', () => {
            resolve(`/uploads/${stream.id.toString()}`)
        })
        stream.end(file.buffer)
    })
}

//route for serving images. might be better way to handle this
app.get('/uploads/:id', async (req, res) => {
    try {
        const { id } = req.params
        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({
                error: 'Invalid image ID',
            })
        }
        const fileId = new mongoose.Types.ObjectId(id)
        const bucket = getBucket()
        const file = await bucket
            .find({
                _id: fileId,
            })
            .next()
        if (!file) {
            return res.status(404).json({
                error: 'No image found',
            })
        }
        res.set(
            'Content-Type',
            file.metadata?.contentType || 'application/octet-stream'
        )
        const stream = bucket.openDownloadStream(fileId)
        stream.on('error', (error) => {
            console.error(error)
            if (!res.headersSent) {
                res.status(500).end()
            } else {
                res.destroy(error)
            }
        })
        stream.pipe(res)
    } catch (error) {
        console.error(error)
        if (!res.headersSent) {
            res.status(500).json({
                error: 'Failed to retrieve image',
            })
        }
    }
})

// Default profile
let profile = JSON.parse(fs.readFileSync(mockDataPath, 'utf8')).profile

//use as a backup
app.get('/api/profile', requireAuth, async (req, res) => {
    return res.json(req.user.profile)
})

// lets you see someone else's profile and the posts they have up
app.get('/api/users/:email/profile', requireAuth, async (req, res) => {
    const userProfile = await profiles
        .findOne({ email: req.params.email })
        .select('name bio picture email -_id')
        .lean()
    if (!userProfile) {
        return res.status(404).json({ error: 'User not found' })
    }
    const userPosts = await posts
        .find({ email: req.params.email })
        .sort({ _id: -1 })
        .select('-_id -__v')
        .lean()
    res.json({ ...userProfile, posts: userPosts })
})

app.post('/api/profile/logout', upload.single('image'), (req, res) => {
    currentUser = null
    profile = null
    res.clearCookie('token')
    res.json(true)
})

app.post(
    '/api/profile',
    requireAuth,
    upload.single('image'),
    async (req, res) => {
        const { name, bio } = req.body
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Name is required' })
        }
        const existingProfile = await profiles.findOne({
            email: req.user.email,
        })
        const temp = req.user
        const tempProfile = {
            name: name.trim(),
            bio: (bio || '').trim(),
            picture: req.file
                ? await uploadImage(req.file)
                : req.body.picture || existingProfile.picture,
            email: temp.email,
        }
        await profiles.updateOne({ email: req.user.email }, tempProfile)
        await posts.updateMany(
            { email: req.user.email },
            {
                $set: {
                    username: tempProfile.name,
                    pfp: tempProfile.picture,
                },
            }
        )
        const convos = await conversations.find({ owners: req.user.email })
        await Promise.all(
            convos.map(async (c) => {
                const index = c.owners.indexOf(req.user.email)
                await conversations.updateOne(
                    { _id: c._id },
                    {
                        $set: {
                            [`username.${index}`]: tempProfile.name,
                            [`pfp.${index}`]: tempProfile.picture,
                        },
                    }
                )
            })
        )
        await notifications.updateMany(
            { senderEmail: req.user.email },
            {
                $set: {
                    title: `New message • ${tempProfile.name ?? ''}`,
                    pfp: tempProfile.picture,
                },
            }
        )
        return res.json(tempProfile)
    }
)

app.get('/api/notifications', requireAuth, async (req, res) => {
    res.json(
        await notifications.find({ email: req.user.email }).sort({ _id: -1 })
    )
})

app.patch('/api/notifications/read-all', requireAuth, async (req, res) => {
    await notifications.updateMany({ email: req.user.email }, { read: true })
    res.json(
        await notifications.find({ email: req.user.email }).sort({ _id: -1 })
    )
})

app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
    const notification = await notifications.findOne({
        id: req.params.id,
        email: req.user.email,
    })
    if (!notification) {
        return res.status(404).json({ error: 'Notification not found' })
    }
    notification.read = true
    await notification.save()
    res.json(notification)
})

// each person has their own read status, so work it out for whoever is asking.
// read: you have seen the newest message. seen: the other person has seen it
const withReadStatus = (convo, email) => {
    // older chats were saved before readBy existed, so fall back to the old read flag
    const readBy = convo.readBy ?? (convo.read ? convo.owners : [])
    const other = convo.owners.find((owner) => owner !== email)
    return {
        ...convo,
        read: readBy.includes(email),
        seen: Boolean(other) && readBy.includes(other),
    }
}

app.get('/api/conversations', requireAuth, async (req, res) => {
    const ownedConversations = await conversations
        .find({ owners: req.user.email })
        .sort({ lastMessageAt: -1 })
        .populate('messages')
        .lean()
    res.json(
        ownedConversations.map((convo) => withReadStatus(convo, req.user.email))
    )
})

app.get('/api/conversations/:id', requireAuth, async (req, res) => {
    const convo = await conversations
        .findOne({ id: req.params.id, owners: req.user.email })
        .populate('messages')
        .lean()
    if (!convo) {
        return res.status(404).json({ error: 'Conversation not found' })
    }
    res.json(withReadStatus(convo, req.user.email))
})

// starts a chat about a post or returns the chat that already exists for that post
app.post('/api/conversations', requireAuth, async (req, res) => {
    const { postId, email, username, pfp, item, location, bounty } = req.body
    if (postId === undefined || postId === null || postId === '') {
        return res.status(400).json({ error: 'Post id is required' })
    }
    const existing = await conversations.findOne({
        postId,
        owners: req.user.email,
    })
    const post = await posts.findOne({ id: postId })
    if (existing) {
        // send the full messages, not just their ids
        await existing.populate('messages')
        return res.json(withReadStatus(existing.toObject(), req.user.email))
    }
    if (!post) {
        return res.status(404).json({ error: 'Post not found' })
    }
    const includeBounty = req.body.includeBounty === 'true'
    const convo = {
        id: crypto.randomUUID(),
        postId,
        email: post.email ?? '',
        owners: [post.email, req.user.email],
        username: [post.username, req.user.profile.name],
        pfp: [post.pfp, req.user.profile.picture],
        item: item ?? '',
        location: location ?? '',
        includeBounty,
        bounty: bounty ?? '',
        // nothing has been sent yet, so there is nothing unread
        readBy: [post.email, req.user.email],
        messages: [],
    }
    await conversations.create(convo)
    res.status(201).json(withReadStatus(convo, req.user.email))
})

// marks the chat as read for you only, not for the other person
app.patch('/api/conversations/:id/read', requireAuth, async (req, res) => {
    const convo = await conversations
        .findOneAndUpdate(
            { id: req.params.id, owners: req.user.email },
            { $addToSet: { readBy: req.user.email } },
            { returnDocument: 'after' }
        )
        .lean()
    if (!convo) {
        return res.status(404).json({ error: 'Conversation not found' })
    }
    res.json(withReadStatus(convo, req.user.email))
})

app.post(
    '/api/conversations/:id/messages',
    requireAuth,
    upload.single('image'),
    async (req, res) => {
        const convo = await conversations.findOne({
            id: req.params.id,
            owners: req.user.email,
        })
        if (!convo) {
            return res.status(404).json({ error: 'Conversation not found' })
        }
        const { text, sender } = req.body
        if (typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ error: 'Message text is required' })
        }
        const yours = convo.owners.indexOf(currentUser.email)
        const other = 1 - yours
        const message = {
            id: crypto.randomUUID(),
            sender:
                sender === currentUser.email
                    ? currentUser.email
                    : convo.owners[other],
            text: text.trim(),
            image: req.file ? await uploadImage(req.file) : null,
            time: new Date().toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
            }),
            createdAt: new Date().toISOString(),
        }
        const sentMessage = await messages.insertOne(message)
        const senderIndex = convo.owners.indexOf(message.sender)
        const recipientEmail = convo.owners.find(
            (e) => e && e !== message.sender
        )
        // add the message to the chat and notify the other person at the same time
        await Promise.all([
            conversations.updateOne(
                { id: req.params.id },
                {
                    $push: { messages: sentMessage._id },
                    // only the sender has seen the new message so far
                    $set: {
                        lastMessageAt: new Date(),
                        readBy: [message.sender],
                    },
                }
            ),
            recipientEmail &&
                notifications.create({
                    id: crypto.randomUUID(),
                    email: recipientEmail,
                    senderEmail: `${convo.owners[senderIndex]}`,
                    title: `New message • ${convo.username[senderIndex] ?? ''}`,
                    description: `About ${convo.item}: ${message.text}`,
                    time: new Date().toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                    }),
                    read: false,
                    link: 'Open Conversation',
                    path: `/messages/${convo.id}`,
                    pfp: convo.pfp[senderIndex] ?? '',
                }),
        ])
        res.status(201).json(message)
    }
)

// mock password kept in memory until real accounts are set up with the database
//let password = 'password123'

//User testing. Using salting and hasing methods learned in AIT

const generateHash = async (password) => {
    const salt = await bcrypt.genSalt(10)
    const hash = await bcrypt.hash(password, salt)
    return hash
}

const checkPassword = async (password, hash) => {
    const passCheck = await bcrypt.compare(password, hash)
    return passCheck
}

app.post('/api/account/password', async (req, res) => {
    //This do be broken
    const { currentPassword, newPassword } = req.body
    if (!currentUser) {
        return res.status(401).json({
            error: 'You need to be logged in to change your password.',
        })
    }
    // stored passwords are hashed, so compare with bcrypt instead of ===
    const correct = await checkPassword(
        currentPassword || '',
        currentUser.password
    )
    if (!correct) {
        return res.status(401).json({ error: 'Current password is incorrect.' })
    }
    if (!newPassword || newPassword.length < 8) {
        return res
            .status(400)
            .json({ error: 'New password must be at least 8 characters.' })
    }
    if (newPassword === currentPassword) {
        return res.status(400).json({
            error: 'New password must be different from your current one.',
        })
    }
    const hash = await generateHash(newPassword)
    await users.updateOne(
        { email: currentUser.email },
        { $set: { password: hash } }
    )
    currentUser = await users.findOne({ email: currentUser.email })
    //users.updateOne()
    res.json({ message: 'Password updated' })
})

app.get('/api/profile/security/:email', async (req, res) => {
    const existing = await users.findOne({ email: req.params.email })
    //const existing = users.some((u) => String(u.email) === req.params.email)
    if (!existing) {
        return res
            .status(401)
            .json({ error: 'Account with email does not exists.' })
    }
    //const user = users.find((u) => String(u.email) === req.params.email)
    res.json(existing.securityQuestion)
})

//To be assigned to a profile by default
const defaultProfile = {
    name: 'Username A',
    bio: 'Lorem ipsum dolor sit amet',
    picture: '/pfps/default.svg',
}

app.post('/api/account/create', async (req, res) => {
    const { fullName, email, password, securityQuestion, securityAnswer } =
        req.body
    const existing = await users.find({ email: email })
    //const existing = users.some((u) => String(u.email) === email)
    if (existing.length != 0) {
        return res
            .status(401)
            .json({ error: 'Account with email already exists.' })
    }
    const hash = await generateHash(password)
    const hash2 = await generateHash(securityAnswer)
    const baseProfile = {
        ...defaultProfile,
        name: fullName || defaultProfile.name,
        email: email,
    }
    const tempProfile = await profiles.create(baseProfile)
    const newUser = await users.create({
        fullName: fullName,
        email: email,
        password: hash,
        securityQuestion: securityQuestion,
        securityAnswer: hash2,
        profile: tempProfile._id,
    })
    // await users.create(newUser)
    //users.push(newUser)
    currentUser = newUser
    profile = baseProfile
    sendToken(res, email)
    res.json({ message: 'Account created' })
})

app.post('/api/account/login', async (req, res) => {
    //NEEDS ATTENTION
    const { email, password } = req.body
    const existing = await users.find({ email: email })
    if (existing.length == 0) {
        return res
            .status(400)
            .json({ error: 'Account with email address does not exist.' })
    }
    const user = await users.findOne({ email: email }).populate('profile')
    const checkPass = await checkPassword(password, user.password)
    if (!checkPass) {
        return res.status(401).json({ error: 'Password is incorrect' })
    }
    currentUser = user
    profile = user.profile //await profiles.findOne({ email: email })
    sendToken(res, email)
    res.json({ message: 'Logged in' })
})

app.post('/api/account/recovery', async (req, res) => {
    const { email, answer, password } = req.body
    const existing = await users.find({ email: email })
    //const existing = users.some((u) => String(u.email) === email)
    if (existing.length == 0) {
        return res
            .status(400)
            .json({ error: 'Account with email address does not exist.' })
    }
    const user = await users.findOne({ email: email })
    const checkPass = await checkPassword(answer, user['securityAnswer'])
    if (!checkPass) {
        return res.status(401).json({ error: 'Password is incorrect' })
    }
    const hash = await generateHash(password)
    const modification = user
    modification['password'] = hash
    await users.updateOne({ email: email }, { $set: { password: hash } })
    //users[user] = modification
    res.json({ message: 'Logged in' })
})

app.post('/api/account/exists', (req, res) => {
    res.json({ message: 'Password updated' })
})

export default app
