import { expect } from 'chai'
import request from 'supertest'
import bcrypt from 'bcrypt'
import app, { createToken } from '../app.js'
import { connectTestDb, clearTestDb, disconnectTestDb } from './helpers.js'
import mongoose from 'mongoose'

const users = mongoose.model('user')

const makeUser = async () => {
    const password = 'password123'
    const salt = await bcrypt.genSalt(10)
    const hash = await bcrypt.hash(password, salt)
    const fullName = 'Test'
    const email = 'test@gmail.com'
    const securityQuestion = "What was your first pet's name?"
    const securityAnswer = 'dog'
    await users.create({ fullName: fullName, email: email, password: hash, securityQuestion: securityQuestion, securityAnswer: securityAnswer })
    return `token=${createToken(email)}`
}

describe('passwords', function () {
    let me
    this.timeout(60000)
    before(connectTestDb)
    afterEach(clearTestDb)
    after(disconnectTestDb)
    describe('POST /api/account/password', function () {
        it('rejects the change when no one is logged in', async function () {
            const res = await request(app).post('/api/account/password').send({
                currentPassword: 'password123',
                newPassword: 'newpassword1',
            })
            expect(res.status).to.equal(401)
        })

        describe('when logged in', function () {
            it('rejects a wrong current password', async function () {
                me = await makeUser()
                const res = await request(app)
                    .post('/api/account/password').set('Cookie', me)
                    .send({ currentPassword: 'wrong', newPassword: 'newpassword1' })
                expect(res.status).to.equal(401)
            })

            it('rejects a new password shorter than 8 characters', async function () {
                me = await makeUser()
                const res = await request(app)
                    .post('/api/account/password').set('Cookie', me)
                    .send({ currentPassword: 'password123', newPassword: 'short' })
                expect(res.status).to.equal(400)
            })

            it('rejects a new password that is the same as the current one', async function () {
                me = await makeUser()
                const res = await request(app).post('/api/account/password').set('Cookie', me).send({
                    currentPassword: 'password123',
                    newPassword: 'password123',
                })
                expect(res.status).to.equal(400)
            })

            it('updates the password', async function () {
                me = await makeUser()
                const res = await request(app).post('/api/account/password').set('Cookie', me).send({
                    currentPassword: 'password123',
                    newPassword: 'newpassword1',
                })
                expect(res.status).to.equal(200)
                expect(res.body.message).to.equal('Password updated')
            })
        })
    })

})