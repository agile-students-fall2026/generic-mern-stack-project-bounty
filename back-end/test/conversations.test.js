import { expect } from 'chai'
import request from 'supertest'
import mongoose from 'mongoose'
import app, { createToken } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'

const users = mongoose.model('user')
const profiles = mongoose.model('profile')
const conversations = mongoose.model('conversation')

// makes a user with a profile and returns their login cookie
const makeUser = async (email, name) => {
    const profile = await profiles.create({
        name,
        bio: 'Hi',
        picture: `/uploads/${name}.png`,
        email,
    })
    await users.create({ email, profile: profile._id })
    return `token=${createToken(email)}`
}

describe('conversations', function () {
    this.timeout(60000)
    let me, owner, postId

    before(connectTestDb)
    after(disconnectTestDb)

    // owner makes a post that "me" can message about
    beforeEach(async function () {
        await clearTestDb()
        me = await makeUser('me@nyu.edu', 'Me')
        owner = await makeUser('owner@nyu.edu', 'Owner')
        const post = await request(app)
            .post('/api/posts')
            .set('Cookie', owner)
            .send({
                title: 'Lost Wallet',
                desc: 'Black leather',
                location: 'Bobst',
            })
        postId = post.body.id
    })

    const startChat = (id = postId) =>
        request(app)
            .post('/api/conversations')
            .set('Cookie', me)
            .send({ postId: id, item: 'Lost Wallet', location: 'Bobst' })

    const send = (convoId, text) =>
        request(app)
            .post(`/api/conversations/${convoId}/messages`)
            .set('Cookie', me)
            .send({ text, sender: 'me@nyu.edu' })

    describe('POST /api/conversations', function () {
        it('rejects when logged out', async function () {
            const res = await request(app)
                .post('/api/conversations')
                .send({ postId })
            expect(res.status).to.equal(401)
        })

        it('rejects a missing post id', async function () {
            const res = await request(app)
                .post('/api/conversations')
                .set('Cookie', me)
                .send({})
            expect(res.status).to.equal(400)
            expect(res.body.error).to.equal('Post id is required')
        })

        it('responds with 404 for an unknown post', async function () {
            const res = await startChat('does-not-exist')
            expect(res.status).to.equal(404)
        })

        it('starts a new conversation', async function () {
            const res = await startChat()
            expect(res.status).to.equal(201)
            expect(res.body.owners).to.deep.equal([
                'owner@nyu.edu',
                'me@nyu.edu',
            ])
            expect(res.body.username).to.deep.equal(['Owner', 'Me'])
            expect(res.body.messages).to.deep.equal([])
        })

        it('returns the same conversation for the same post', async function () {
            const first = await startChat()
            const second = await startChat()
            expect(second.status).to.equal(200)
            expect(second.body.id).to.equal(first.body.id)
            expect(await conversations.countDocuments()).to.equal(1)
        })
    })

    describe('GET /api/conversations', function () {
        it('rejects when logged out', async function () {
            const res = await request(app).get('/api/conversations')
            expect(res.status).to.equal(401)
        })

        it('only returns your own conversations', async function () {
            await startChat()
            const other = await makeUser('other@nyu.edu', 'Other')
            const mine = await request(app)
                .get('/api/conversations')
                .set('Cookie', me)
            const theirs = await request(app)
                .get('/api/conversations')
                .set('Cookie', other)
            expect(mine.body).to.have.length(1)
            expect(theirs.body).to.have.length(0)
        })

        it('includes the messages', async function () {
            const chat = await startChat()
            await send(chat.body.id, 'Is it black?')
            const res = await request(app)
                .get('/api/conversations')
                .set('Cookie', me)
            expect(res.body[0].messages[0].text).to.equal('Is it black?')
        })

        it('puts the conversation with the newest message first', async function () {
            const post2 = await request(app)
                .post('/api/posts')
                .set('Cookie', owner)
                .send({ title: 'Lost Keys', desc: 'Red keychain' })
            const older = await startChat()
            const newer = await startChat(post2.body.id)

            // newest chat is first before any messages
            let res = await request(app)
                .get('/api/conversations')
                .set('Cookie', me)
            expect(res.body[0].id).to.equal(newer.body.id)

            // sending a message in the older chat moves it to the top
            await send(older.body.id, 'Still looking?')
            res = await request(app).get('/api/conversations').set('Cookie', me)
            expect(res.body[0].id).to.equal(older.body.id)
        })
    })

    describe('GET /api/conversations/:id', function () {
        it('responds with one conversation', async function () {
            const chat = await startChat()
            const res = await request(app)
                .get(`/api/conversations/${chat.body.id}`)
                .set('Cookie', me)
            expect(res.status).to.equal(200)
            expect(res.body.id).to.equal(chat.body.id)
        })

        it('responds with 404 for an unknown conversation', async function () {
            const res = await request(app)
                .get('/api/conversations/does-not-exist')
                .set('Cookie', me)
            expect(res.status).to.equal(404)
            expect(res.body.error).to.equal('Conversation not found')
        })

        it("responds with 404 for someone else's conversation", async function () {
            const chat = await startChat()
            const other = await makeUser('other@nyu.edu', 'Other')
            const res = await request(app)
                .get(`/api/conversations/${chat.body.id}`)
                .set('Cookie', other)
            expect(res.status).to.equal(404)
        })
    })

    describe('PATCH /api/conversations/:id/read', function () {
        it('marks a conversation as read', async function () {
            const chat = await startChat()
            const res = await request(app)
                .patch(`/api/conversations/${chat.body.id}/read`)
                .set('Cookie', me)
            expect(res.status).to.equal(200)
            expect(res.body.read).to.equal(true)
        })

        it('responds with 404 for an unknown conversation', async function () {
            const res = await request(app)
                .patch('/api/conversations/does-not-exist/read')
                .set('Cookie', me)
            expect(res.status).to.equal(404)
        })
    })
    describe('read status', function () {
        // gets the chat the way the owner of the post sees it
        const ownerView = (convoId) =>
            request(app)
                .get(`/api/conversations/${convoId}`)
                .set('Cookie', owner)

        const myView = (convoId) =>
            request(app).get(`/api/conversations/${convoId}`).set('Cookie', me)

        it('starts a new chat as read for both people', async function () {
            const chat = await startChat()
            expect((await myView(chat.body.id)).body.read).to.equal(true)
            expect((await ownerView(chat.body.id)).body.read).to.equal(true)
        })

        it('makes a new message unread only for the other person', async function () {
            const chat = await startChat()
            await send(chat.body.id, 'Is it black?')
            expect((await myView(chat.body.id)).body.read).to.equal(true)
            expect((await ownerView(chat.body.id)).body.read).to.equal(false)
        })

        it('shows unread in the conversations list', async function () {
            const chat = await startChat()
            await send(chat.body.id, 'Is it black?')
            const res = await request(app)
                .get('/api/conversations')
                .set('Cookie', owner)
            expect(res.body[0].read).to.equal(false)
        })

        it('only marks the chat as read for the person who opened it', async function () {
            const chat = await startChat()
            await send(chat.body.id, 'Is it black?')
            const res = await request(app)
                .patch(`/api/conversations/${chat.body.id}/read`)
                .set('Cookie', owner)
            expect(res.body.read).to.equal(true)
            expect((await myView(chat.body.id)).body.read).to.equal(true)
        })

        it('shows seen once the other person opens the chat', async function () {
            const chat = await startChat()
            await send(chat.body.id, 'Is it black?')
            expect((await myView(chat.body.id)).body.seen).to.equal(false)
            await request(app)
                .patch(`/api/conversations/${chat.body.id}/read`)
                .set('Cookie', owner)
            expect((await myView(chat.body.id)).body.seen).to.equal(true)
        })
    })
    describe('POST /api/conversations/:id/messages', function () {
        it('adds a message from you', async function () {
            const chat = await startChat()
            const res = await send(chat.body.id, '  Yes, I have it!  ')
            expect(res.status).to.equal(201)
            expect(res.body.text).to.equal('Yes, I have it!')
            expect(res.body.sender).to.equal('me@nyu.edu')

            const convo = await request(app)
                .get(`/api/conversations/${chat.body.id}`)
                .set('Cookie', me)
            expect(convo.body.messages.at(-1).text).to.equal('Yes, I have it!')
        })

        it('rejects an empty message', async function () {
            const chat = await startChat()
            const res = await send(chat.body.id, '   ')
            expect(res.status).to.equal(400)
            expect(res.body.error).to.equal('Message text is required')
        })

        it('rejects a missing message', async function () {
            const chat = await startChat()
            const res = await request(app)
                .post(`/api/conversations/${chat.body.id}/messages`)
                .set('Cookie', me)
                .send({})
            expect(res.status).to.equal(400)
        })

        it('responds with 404 for an unknown conversation', async function () {
            const res = await send('does-not-exist', 'Hello?')
            expect(res.status).to.equal(404)
        })
    })
})
