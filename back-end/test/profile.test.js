import { expect } from 'chai'
import request from 'supertest'
import app, { createToken } from '../app.js'
import {
    connectTestDb,
    clearTestDb,
    disconnectTestDb,
    loginAs,
    logout,
} from './helpers.js'
import mongoose from 'mongoose'
import '../db.js'

const users = mongoose.model('user')
const profiles = mongoose.model('profile')
let token

describe('GET /api/profile', function () {
    this.timeout(60000)
    before(connectTestDb)
    afterEach(clearTestDb)
    after(disconnectTestDb)

    it('rejects when no one is logged in', async function () {
        const res = await request(app).get('/api/profile')
        expect(res.status).to.equal(401)
    })

    it('responds with the logged-in user profile', async function () {
        const profile = await profiles.create({
            name: 'Tester',
            bio: 'Hi',
            picture: '/uploads/test.png',
            email: 'tester@nyu.edu',
        })

        const user = await users.create({
            email: 'tester@nyu.edu',
            profile: profile._id,
        })
        token = await createToken(user.email)

        const res = await request(app)
            .get('/api/profile')
            .set('Cookie', `token=${token}`)
        expect(res.status).to.equal(200)
        expect(res.body).to.include.all.keys('name', 'bio', 'picture')
    })
})

describe('POST /api/profile', function () {
    this.timeout(60000)
    before(connectTestDb)
    beforeEach(async () => {
        const profile = await profiles.create({
            name: 'Tester',
            bio: 'Hi',
            picture: '/uploads/test.png',
            email: 'tester@nyu.edu',
        })

        const user = await users.create({
            email: 'tester@nyu.edu',
            profile: profile._id,
        })
        token = await createToken(user.email)
    })
    afterEach(async () => {
        await clearTestDb()
    })
    after(disconnectTestDb)

    it('updates and returns the profile', async function () {
        const res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({ name: '  Test User  ', bio: 'Hello' })
        expect(res.status).to.equal(200)
        expect(res.body.name).to.equal('Test User')
        expect(res.body.bio).to.equal('Hello')
    })

    it('keeps the old picture when no new one is uploaded', async function () {
        const res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({ name: 'Test User', bio: 'Hello' })
        expect(res.body.picture).to.equal('/uploads/test.png')
    })

    it('rejects an empty name', async function () {
        const res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({ name: '   ' })
        expect(res.status).to.equal(400)
        expect(res.body.error).to.equal('Name is required')
    })

    it('rejects when no one is logged in', async function () {
        const res = await request(app)
            .post('/api/profile')
            .send({ name: 'Test User' })
        expect(res.status).to.equal(401)
    })

    it('updates old posts with new profile', async function () {
        const post = {
            title: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        let res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post)
        expect(res.status).to.equal(201)

        res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({
                name: 'new name',
                email: 'tester@nyu.edu',
                picture: '/uploads/new.png',
            })
        expect(res.status).to.equal(200)

        let posts = await request(app).get('/api/posts')
        posts = posts.body.filter((post) => post.email === 'tester@nyu.edu')
        console.log('Posts:', posts)
        posts.forEach((post) => {
            expect(post.username).to.equal('new name')
            expect(post.pfp).to.equal('/uploads/new.png')
        })
    })

    it('updates conversations with new profile', async function () {
        // added new post bc convo takes usernames/pfps from corresponding postId
        let post = {
            title: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        const postRes = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post)
        const postId = postRes.body.id
        expect(postRes.status).to.equal(201)

        let convo = {
            postId: `${postId}`,
            item: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        const convoRes = await request(app)
            .post('/api/conversations')
            .set('Cookie', `token=${token}`)
            .send(convo)
        expect(convoRes.status).to.equal(201)

        const res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({
                name: 'new name',
                email: 'tester@nyu.edu',
                picture: '/uploads/new.png',
            })
        expect(res.status).to.equal(200)

        let convos = await request(app)
            .get('/api/conversations')
            .set('Cookie', `token=${token}`)
        convos = convos.body.filter((convo) => convo.email === 'tester@nyu.edu')
        convos.forEach((convo) => {
            const index = convo.owners.indexOf('tester@nyu.edu')
            expect(convo.username[index]).to.equal('new name')
            expect(convo.pfp[index]).to.equal('/uploads/new.png')
        })
    })

    it('updates notifications with new profile', async function () {
        const otherProfile = await profiles.create({
            name: 'Testee',
            bio: 'Hi',
            picture: '/uploads/testee.png',
            email: 'testee@nyu.edu',
        })
        const otherUser = await users.create({
            email: 'testee@nyu.edu',
            profile: otherProfile._id,
        })
        const otherToken = await createToken(otherUser.email)
        let post = {
            title: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        const postRes = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${otherToken}`)
            .send(post)
        const postId = postRes.body.id
        // console.log('Post res:', postRes.status, postRes.body)
        expect(postRes.status).to.equal(201)

        let convo = {
            postId: `${postId}`,
            item: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        const convoRes = await request(app)
            .post('/api/conversations')
            .set('Cookie', `token=${token}`)
            .send(convo)
        const convoId = convoRes.body.id
        // console.log('Convo res:', convoRes.status, convoRes.body)
        expect(convoRes.status).to.equal(201)

        let msg = {
            text: 'testing',
            sender: 'tester@nyu.edu',
        }
        const msgRes = await request(app)
            .post(`/api/conversations/${convoId}/messages`)
            .set('Cookie', `token=${token}`)
            .send(msg)
        // console.log('Msg res:', msgRes.status, msgRes.body)
        expect(msgRes.status).to.equal(201)

        const res = await request(app)
            .post('/api/profile')
            .set('Cookie', `token=${token}`)
            .send({
                name: 'new name',
                email: 'tester@nyu.edu',
                picture: '/uploads/new.png',
            })
        expect(res.status).to.equal(200)

        let notifs = await request(app)
            .get('/api/notifications')
            .set('Cookie', `token=${otherToken}`)
        notifs = notifs.body.filter(
            (notif) => notif.senderEmail === 'tester@nyu.edu'
        )
        notifs.forEach((notif) => {
            expect(notif.title).to.equal('New message • new name')
            expect(notif.pfp).to.equal('/uploads/new.png')
        })
    })
})
