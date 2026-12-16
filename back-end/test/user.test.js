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

describe('GET /api/account/me', function () {
    it('responds with the user', async function () {
        this.timeout(60000)
        await connectTestDb()
        await clearTestDb()
        const users = mongoose.model('user')
        const profiles = mongoose.model('profile')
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
        const token = await createToken(user.email)
        await loginAs(user)
        const res = await request(app)
            .get('/api/account/me')
            .set('Cookie', `token=${token}`)
        expect(res.status).to.equal(200)
        expect(res.body).to.include.all.keys('email', 'profile')
        expect(res.body.profile).to.include.all.keys('name', 'picture', 'bio')
        await logout()
        await disconnectTestDb()
    })
})
