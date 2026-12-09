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
const notifications = mongoose.model('notification')

describe('Notifications', function () {
    let me, other, api

    before(async function () {
        this.timeout(60000)
        await connectTestDb()
    })

    after(disconnectTestDb)

    afterEach(logout)

    beforeEach(async function () {
        await clearTestDb()

        me = await users.create({
            email: 'me@gmail.com',
            password: 'hash',
        })

        other = await users.create({
            email: 'other@gmail.com',
            password: 'hash',
        })

        api = loginAs(me)
    })

    const notify = (user, title) =>
        notifications.create({
            id: crypto.randomUUID(),
            email: user.email,
            title,
            read: false,
        })

    describe('GET /api/notifications', function () {
        it('responds with 401 when logged out', async function () {
            const res = await request(app).get('/api/notifications')

            expect(res.status).to.equal(401)
        })

        it('only returns your own notifications', async function () {
            await notify(me, 'For me')
            await notify(other, 'For someone else')

            const res = await api.get('/api/notifications')

            expect(res.status).to.equal(200)
            expect(res.body.map((n) => n.title)).to.deep.equal(['For me'])
        })
    })

    describe('PATCH /api/notifications/:id/read', function () {
        it('marks one of your notifications as read', async function () {
            const n = await notify(me, 'For me')

            const res = await api.patch(`/api/notifications/${n.id}/read`)

            expect(res.status).to.equal(200)
            expect(res.body.id).to.equal(n.id)
            expect(res.body.read).to.equal(true)

            const updated = await notifications.findOne({ id: n.id })
            expect(updated.read).to.equal(true)
        })

        it("responds with 404 for someone else's notification", async function () {
            const n = await notify(other, 'For someone else')

            const res = await api.patch(`/api/notifications/${n.id}/read`)

            expect(res.status).to.equal(404)

            const unchanged = await notifications.findOne({ id: n.id })
            expect(unchanged.read).to.equal(false)
        })

        it('responds with 404 for an unknown notification', async function () {
            const res = await api.patch(
                '/api/notifications/does-not-exist/read'
            )

            expect(res.status).to.equal(404)
            expect(res.body.error).to.equal('Notification not found')
        })
    })

    describe('PATCH /api/notifications/read-all', function () {
        it('only marks your own notifications as read', async function () {
            const first = await notify(me, 'First notification')
            const second = await notify(me, 'Second notification')
            const theirs = await notify(other, 'For someone else')

            const res = await api.patch('/api/notifications/read-all')

            expect(res.status).to.equal(200)
            expect(res.body).to.have.lengthOf(2)
            expect(res.body.every((n) => n.read === true)).to.equal(true)

            const updatedFirst = await notifications.findOne({ id: first.id })
            const updatedSecond = await notifications.findOne({ id: second.id })
            const unchanged = await notifications.findOne({ id: theirs.id })

            expect(updatedFirst.read).to.equal(true)
            expect(updatedSecond.read).to.equal(true)
            expect(unchanged.read).to.equal(false)
        })
    })
})
