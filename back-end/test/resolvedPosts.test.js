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

describe('resolved posts', function () {
    this.timeout(60000)
    let tester

    before(connectTestDb)
    beforeEach(async function () {
        tester = await users.create({
            fullName: 'Tester',
            email: 'tester@nyu.edu',
        })
    })
    afterEach(async function () {
        logout()
        await clearTestDb()
    })
    after(disconnectTestDb)

    describe('GET /api/posts/resolved', function () {
        it('rejects when no one is logged in', async function () {
            const res = await request(app).get('/api/posts/resolved')
            expect(res.status).to.equal(401)
        })

        it('responds with a list of resolved posts', async function () {
            const res = await loginAs(tester).get('/api/posts/resolved')
            expect(res.status).to.equal(200)
            expect(res.body).to.be.an('array')
        })

        it('only returns your own resolved posts', async function () {
            await mongoose.model('resolvedPost').create({
                email: 'someone@nyu.edu',
                title: 'Not mine',
                category: 'lost',
            })
            const res = await loginAs(tester).get('/api/posts/resolved')
            expect(res.body).to.have.length(0)
        })
    })

    describe('POST /api/posts/resolved', function () {
        const post = {
            title: 'Lost Keys',
            category: 'lost',
            location: 'Bobst Library',
            date: '2026-11-02',
        }

        it('rejects when no one is logged in', async function () {
            const res = await request(app)
                .post('/api/posts/resolved')
                .send(post)
            expect(res.status).to.equal(401)
        })

        it('adds a resolved post to the history', async function () {
            const res = await loginAs(tester)
                .post('/api/posts/resolved')
                .send(post)
            expect(res.status).to.equal(201)
            expect(res.body).to.deep.equal({
                ...post,
                email: 'tester@nyu.edu',
            })

            const history = await loginAs(tester).get('/api/posts/resolved')
            expect(history.body[0]).to.deep.equal({
                ...post,
                email: 'tester@nyu.edu',
            })
        })

        it('shows the newest resolved post first', async function () {
            await loginAs(tester)
                .post('/api/posts/resolved')
                .send({ title: 'Older', category: 'lost' })
            await loginAs(tester)
                .post('/api/posts/resolved')
                .send({ title: 'Newer', category: 'found' })
            const history = await loginAs(tester).get('/api/posts/resolved')
            expect(history.body[0].title).to.equal('Newer')
        })

        it('rejects a post without a title', async function () {
            const res = await loginAs(tester)
                .post('/api/posts/resolved')
                .send({ category: 'lost' })
            expect(res.status).to.equal(400)
        })
    })
})
