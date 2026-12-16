import { expect } from 'chai'
import request from 'supertest'
import mongoose from 'mongoose'
import app from '../app.js'
import {
    connectTestDb,
    clearTestDb,
    disconnectTestDb,
    loginAs,
    logout,
} from './helpers.js'

const users = mongoose.model('user')
const profiles = mongoose.model('profile')
const posts = mongoose.model('post')

describe('GET /api/users/:email/profile', function () {
    this.timeout(60000)
    let viewer

    before(connectTestDb)
    beforeEach(async function () {
        viewer = await users.create({
            fullName: 'Viewer',
            email: 'viewer@nyu.edu',
        })
        const profile = await profiles.create({
            name: 'Other Person',
            bio: 'I find things',
            picture: '/uploads/other.png',
            email: 'other@nyu.edu',
        })
        await users.create({
            fullName: 'Other Person',
            email: 'other@nyu.edu',
            password: 'secret-hash',
            profile: profile._id,
        })
    })
    afterEach(async function () {
        logout()
        await clearTestDb()
    })
    after(disconnectTestDb)

    it('rejects when no one is logged in', async function () {
        const res = await request(app).get('/api/users/other@nyu.edu/profile')
        expect(res.status).to.equal(401)
    })

    it('responds with 404 for a user that does not exist', async function () {
        const res = await loginAs(viewer).get(
            '/api/users/nobody@nyu.edu/profile'
        )
        expect(res.status).to.equal(404)
    })

    it('responds with the name, bio and picture', async function () {
        const res = await loginAs(viewer).get(
            '/api/users/other@nyu.edu/profile'
        )
        expect(res.status).to.equal(200)
        expect(res.body.name).to.equal('Other Person')
        expect(res.body.bio).to.equal('I find things')
        expect(res.body.picture).to.equal('/uploads/other.png')
    })

    it('does not send back private account info', async function () {
        const res = await loginAs(viewer).get(
            '/api/users/other@nyu.edu/profile'
        )
        expect(res.body).to.not.have.any.keys(
            'password',
            'securityAnswer',
            '_id'
        )
    })

    it('only includes posts made by that user, newest first', async function () {
        await posts.create({
            id: '1',
            email: 'other@nyu.edu',
            title: 'Lost Keys',
            category: 'lost',
        })
        await posts.create({
            id: '2',
            email: 'viewer@nyu.edu',
            title: 'Not theirs',
            category: 'found',
        })
        await posts.create({
            id: '3',
            email: 'other@nyu.edu',
            title: 'Found Wallet',
            category: 'found',
        })
        const res = await loginAs(viewer).get(
            '/api/users/other@nyu.edu/profile'
        )
        expect(res.body.posts.map((p) => p.title)).to.deep.equal([
            'Found Wallet',
            'Lost Keys',
        ])
    })
})
