import { expect } from 'chai'
import request from 'supertest'
import app, { setCurrentUser } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'
import mongoose from 'mongoose'
import bcrypt from 'bcrypt'

// these tests only check the "rejected" cases so mockData.json never gets changed

const users = mongoose.model('user')

const createTestAccount = async () => {
    const password = 'password123'
    const salt = await bcrypt.genSalt(10)
    const hash = await bcrypt.hash(password, salt)
    const fullName = 'Test'
    const email = 'test@gmail.com'
    const securityQuestion = "What was your first pet's name?"
    const securityAnswer = 'dog'
    await users.create({ fullName: fullName, email: email, password: hash, securityQuestion: securityQuestion, securityAnswer: securityAnswer })
}

describe('accounts', function () {
    this.timeout(60000)
    before(connectTestDb)
    beforeEach(createTestAccount)
    afterEach(clearTestDb)
    after(disconnectTestDb)
    describe('POST /api/account/create', function () {
        it('rejects an email that already has an account', async function () {
            const password = 'password123'
            const fullName = 'Test'
            const email = 'test@gmail.com'
            const securityAnswer = 'dog'
            const res = await request(app).post('/api/account/create').send({
                fullName: fullName,
                email: email,
                password: password,
                securityAnswer: securityAnswer,
            })
            expect(res.status).to.equal(401)
            expect(res.body.error).to.equal('Account with email already exists.')
        })

    })
    describe('POST /api/account/login', function () {
        it('rejects an email with no account', async function () {
            const res = await request(app)
                .post('/api/account/login')
                .send({ email: 'nobody@nyu.edu', password: 'password123' })
            expect(res.status).to.equal(400)
            expect(res.body.error).to.equal(
                'Account with email address does not exist.'
            )
        })

        it('rejects a wrong password', async function () {
            const res = await request(app)
                .post('/api/account/login')
                .send({ email: 'test@gmail.com', password: 'definitelywrong' })
            expect(res.status).to.equal(401)
            expect(res.body.error).to.equal('Password is incorrect')
        })
    })
    describe('GET /api/profile/security/:email', function () {
        it('rejects an email with no account', async function () {
            const res = await request(app).get(
                '/api/profile/security/nobody@nyu.edu'
            )
            expect(res.status).to.equal(401)
        })

        it('returns the security question for an account', async function () {
            const res = await request(app).get(
                '/api/profile/security/test@gmail.com'
            )
            expect(res.status).to.equal(200)
            expect(res.body).to.equal("What was your first pet's name?")
        })
    })
    describe('POST /api/account/recovery', function () {
        it('rejects an email with no account', async function () {
            const res = await request(app).post('/api/account/recovery').send({
                email: 'nobody@nyu.edu',
                answer: 'dog',
                password: 'newpassword1',
            })
            expect(res.status).to.equal(400)
        })

        it('rejects a wrong security answer', async function () {
            const res = await request(app).post('/api/account/recovery').send({
                email: 'test@gmail.com',
                answer: 'definitelywrong',
                password: 'newpassword1',
            })
            expect(res.status).to.equal(401)
        })
    })
})
