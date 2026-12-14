import { expect } from 'chai'
import request from 'supertest'
import app, { createToken } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'
import mongoose from 'mongoose'
import '../db.js'

const users = mongoose.model('user')
const profiles = mongoose.model('profile')
let token

describe('GET /api/posts', function () {    this.timeout(60000)
    before(connectTestDb)
    afterEach(clearTestDb)
    after(disconnectTestDb)

    it('responds with a list of posts', async function () {
        const profile = await profiles.create({
            name: 'Tester',
            bio: 'Hi',
            picture: '/uploads/test.png',
            email: 'tester@nyu.edu'
        })
        const user = await users.create({
            email: 'tester@nyu.edu',
            profile: profile._id
        })
        token = await createToken(user.email)

        let post1 = {
            title: 'Post 1',
            desc: 'This is post 1.',
        }
        const postRes1 = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post1)
        expect(postRes1.status).to.equal(201)

        let post2 = {
            title: 'Post 2',
            desc: 'This is post 2.',
        }
        const postRes2 = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post2)
        expect(postRes2.status).to.equal(201)

        const res = await request(app).get('/api/posts')
        expect(res.status).to.equal(200)
        expect(res.body).to.be.an('array')
        expect(res.body.length).to.equal(2)
    })
})

describe('POST /api/posts', function () {
    before(connectTestDb)
    beforeEach(async () => {
        const profile = await profiles.create({
            name: 'Tester',
            bio: 'Hi',
            picture: '/uploads/test.png',
            email: 'tester@nyu.edu'
        })

        const user = await users.create({
            email: 'tester@nyu.edu',
            profile: profile._id
        })
        token = await createToken(user.email)
    })
    afterEach(clearTestDb)
    after(disconnectTestDb)

    it('rejects if no title', async function () {
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send({
                title: '',
                desc: 'placeholder',
            })
        expect(res.status).to.equal(400)
    })

    it('rejects if no description', async function () {
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send({
                title: 'placeholder',
                desc: ' ',
            })
        expect(res.status).to.equal(400)
    })

    it('ignores empty bounty if not including bounty', async function () {
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
                .send({
                title: 'title',
                desc: 'desc',
                includeBounty: 'false',
                bounty: ' ',
            })
        expect(res.status).to.equal(201)
    })

    it('rejects if no bounty when including bounty', async function () {
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send({
                title: 'title',
                desc: 'desc',
                includeBounty: 'true',
                bounty: '',
            })
        expect(res.status).to.equal(400)
    })

    it('rejects if bounty is whitespace when including bounty', async function () {
        const res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send({
                title: 'title',
                desc: 'desc',
                includeBounty: 'true',
                bounty: '  ',
            })
        expect(res.status).to.equal(400)
    })

    // i'd rather have image testing go in a separate file now, 
    // what with it being changed from my original questionable
    // setup

    it('adds a new post to home', async function () {
        let post1 = {
            title: 'Post 1',
            desc: 'This is post 1.',
        }
        const postRes1 = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post1)
        expect(postRes1.status).to.equal(201)

        let post2 = {
            title: 'Post 2',
            desc: 'This is post 2.',
        }
        const postRes2 = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post2)
        expect(postRes2.status).to.equal(201)
        let res = await request(app).get('/api/posts')
        expect(res.status).to.equal(200)
        expect(res.body).to.be.an('array')
        expect(res.body.length).to.equal(2)

        let post = {
            title: 'Lost Keys',
            desc: 'Please help, I lost my keys!',
            category: 'lost',
            location: 'Bobst Library',
            date: '2026-11-02', 
            includeBounty: 'true', 
            bounty: '4'
        }
        res = await request(app)
            .post('/api/posts')
            .set('Cookie', `token=${token}`)
            .send(post)
        expect(res.status).to.equal(201)
        expect(res.body).to.include({ ...post, includeBounty: true, bounty: 4 })

        post = res.body
        res = await request(app).get('/api/posts')
        expect(res.status).to.equal(200)
        expect(res.body[0]).to.include(post)
        expect(res.body.length).to.equal(3)
    })
})
