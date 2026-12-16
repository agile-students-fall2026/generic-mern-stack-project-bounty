import { expect } from 'chai'
import request from 'supertest'
import app, { createToken } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'
import mongoose from 'mongoose'
import '../db.js'

const users = mongoose.model('user')
const profiles = mongoose.model('profile')
let token

describe('DELETE /api/posts/:id', function () {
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
    afterEach(clearTestDb)
    after(disconnectTestDb)

    it('rejects if no valid post id found', async function () {
        const res = await request(app)
            .delete('/api/posts/-1')
            .set('Cookie', `token=${token}`)
        expect(res.status).to.equal(404)
        expect(res.body).to.deep.equal({ error: 'Post id not found' })
    })

    it('rejects if user did not create post', async function () {
        const otherProfile = await profiles.create({
            name: 'Testee',
            bio: 'Hello',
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
        let res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${otherToken}`)
            .send(post)
        expect(res.status).to.equal(201)
        post = res.body

        res = await request(app)
            .delete(`/api/posts/${post.id}`)
            .set('Cookie', `token=${token}`)
        expect(res.status).to.equal(403)
        expect(res.body).to.deep.equal({
            error: 'Users can only delete posts that belong to them',
        })
    })

    it('deletes if post id is found', async function () {
        let post = {
            title: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
        }
        let res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post)
        expect(res.status).to.equal(201)
        post = res.body

        res = await request(app)
            .delete(`/api/posts/${post.id}`)
            .set('Cookie', `token=${token}`)
        expect(res.status).to.equal(200)
        expect(res.body).to.deep.equal({ message: 'success delete' })
    })
})
