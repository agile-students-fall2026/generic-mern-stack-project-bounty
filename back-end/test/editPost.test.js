import { expect } from 'chai'
import request from 'supertest'
import app, { createToken } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'
import mongoose from 'mongoose'
import '../db.js'

const validEdit = {
    category: 'lost',
    title: 'Lost Textbook',
    desc: 'Blue cover, left on the 3rd floor',
    date: '2026-11-02',
    time: '',
    location: 'Bobst Library',
    image: '/uploads/old.png',
    includeBounty: 'false',
    bounty: '',
}
const users = mongoose.model('user')
const profiles = mongoose.model('profile')
let token
let postId

describe('POST /api/posts/edit', function () {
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
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send({
                category: 'lost',
                title: 'Lost Textbook',
                desc: 'Blue cover, left on the 3rd floor',
                date: '2026-11-02',
                time: '',
                location: 'Bobst Library',
                image: '/uploads/old.png',
                includeBounty: 'false',
                bounty: '',
            })
        postId = res.body.id
    })
    afterEach(clearTestDb)
    after(disconnectTestDb)

    it('rejects if no title', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                title: '',
                id: postId,
            })
        expect(res.status).to.equal(400)
        expect(res.body.error).to.equal('Title and description are required')
    })

    it('rejects if the description is only whitespace', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                desc: '   ',
                id: postId,
            })
        expect(res.status).to.equal(400)
        expect(res.body.error).to.equal('Title and description are required')
    })

    it('rejects if including a bounty with no bounty', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                includeBounty: 'true',
                bounty: '',
                id: postId,
            })
        expect(res.status).to.equal(400)
        expect(res.body.error).to.equal(
            'If including bounty, bounty is required'
        )
    })

    it('rejects if the bounty is whitespace when including a bounty', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                includeBounty: 'true',
                bounty: '   ',
                id: postId,
            })
        expect(res.status).to.equal(400)
    })

    it('rejects editing a post that does not exist', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: 'does-not-exist',
            })
        expect(res.status).to.equal(400)
        expect(res.body.error).to.equal('Trying to edit a non existing post')
    })

    it('ignores an empty bounty when not including a bounty', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                bounty: '   ',
                id: postId,
            })
        expect(res.status).to.equal(201)
    })

    it('updates the post in the same spot', async function () {
        let res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: postId,
            })
        expect(res.status).to.equal(201)
        expect(res.body.title).to.equal('Lost Textbook')
        expect(res.body.desc).to.equal('Blue cover, left on the 3rd floor')

        res = await request(app).get('/api/posts')
        expect(res.body.length).to.equal(1)
        expect(res.body[0].title).to.equal('Lost Textbook')
        expect(res.body.some((p) => p.title === 'Lost Book')).to.equal(false)
    })

    it('keeps the same id after editing', async function () {
        let res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: postId,
            })
        expect(res.body.id).to.equal(postId)

        res = await request(app).get('/api/posts')
        expect(res.body[0].id).to.equal(postId)
    })

    it('does not change the other posts', async function () {
        const before = await request(app).get('/api/posts')
        await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: postId,
            })
        const after = await request(app).get('/api/posts')
        expect(after.body[1]).to.deep.equal(before.body[1])
    })

    it('trims the title and description', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                title: '  Lost Textbook  ',
                desc: '  Blue cover  ',
                id: postId,
            })
        expect(res.body.title).to.equal('Lost Textbook')
        expect(res.body.desc).to.equal('Blue cover')
    })

    it('defaults the category to lost', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                category: '',
                id: postId,
            })
        expect(res.body.category).to.equal('lost')
    })

    it('keeps the existing image when no new image is uploaded', async function () {
        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                image: '',
                id: postId,
            })
        expect(res.body.image).to.equal('/uploads/old.png')
    })

    it('updates conversations with edited post', async function () {
        const convo = {
            postId: `${postId}`,
            item: 'Lost Textbook',
            location: 'Bobst Library',
            includeBounty: 'false',
            bounty: '',
        }
        const convoRes = await request(app)
            .post('/api/conversations')
            .set('Cookie', `token=${token}`)
            .send(convo)
        expect(convoRes.status).to.equal(201)
        expect(convoRes.body.item).to.equal('Lost Textbook')
        expect(convoRes.body.location).to.equal('Bobst Library')
        expect(convoRes.body.includeBounty).to.equal(false)
        expect(convoRes.body.bounty).to.equal('')

        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: postId,
                title: 'changed',
                location: 'changed',
                includeBounty: 'true',
                bounty: '4',
            })
        expect(res.status).to.equal(201)

        let convos = await request(app)
            .get('/api/conversations')
            .set('Cookie', `token=${token}`)
        convos = convos.body.filter((convo) => convo.postId === postId)
        convos.forEach((convo) => {
            expect(convo.item).to.equal('changed')
            expect(convo.location).to.equal('changed')
            expect(convo.includeBounty).to.equal(true)
            expect(convo.bounty).to.equal(4)
        })
    })

    it('updates notifications with edited post', async function () {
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
        const convo = {
            postId: `${postId}`,
            item: 'Lost Textbook',
            location: 'Bobst Library',
            includeBounty: 'false',
            bounty: '',
        }
        const convoRes = await request(app)
            .post('/api/conversations')
            .set('Cookie', `token=${otherToken}`)
            .send(convo)
        const convoId = convoRes.body.id
        expect(convoRes.status).to.equal(201)
        expect(convoRes.body.item).to.equal('Lost Textbook')

        const msg = {
            text: 'testing',
            sender: 'testee@nyu.edu',
        }
        const msgRes = await request(app)
            .post(`/api/conversations/${convoId}/messages`)
            .set('Cookie', `token=${otherToken}`)
            .send(msg)
        expect(msgRes.status).to.equal(201)

        const res = await request(app)
            .post('/api/posts/edit')
            .set('Cookie', `token=${token}`)
            .send({
                ...validEdit,
                id: postId,
                title: 'changed',
            })
        expect(res.status).to.equal(201)

        let notifs = await request(app)
            .get('/api/notifications')
            .set('Cookie', `token=${token}`)
        notifs = notifs.body.filter(
            (notif) => notif.path === `/messages/${convoId}`
        )
        notifs.forEach((notif) => {
            expect(notif.description).to.equal('About changed: testing')
        })
    })
})
