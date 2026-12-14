import './Messages.css'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

const Messages = ({ currentUser, conversations, setConversations }) => {
    const [search, setSearch] = useState('')

    useEffect(() => {
        fetch('/api/conversations')
        .then((res) => {
            if (!res.ok) throw new Error('Failed to fetch conversations')
            return res.json()
        })
        .then((data) => setConversations(data))
        .catch(() => setError('Could not load conversations. Try again.'))
    }, [setConversations])

    const filtered = conversations.filter((c) => {
        const otherIndex = c.owners[0] === currentUser.email ? 1 : 0
        const username = c.username?.[otherIndex] ?? 'uh oh'
        const item = c.item ?? 'no title'
        return (
            username
                .toLowerCase()
                .includes(search.toLowerCase()) ||
            item.toLowerCase().includes(search.toLowerCase())
        )
    })

    return (
        <div className="messages">
            <h1>Messages</h1>

            <div className="messageSearch">
                <label htmlFor="search">Search conversations</label>
                <input
                    id="search"
                    type="text"
                    placeholder="Search students or items"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            <div className="messageList">
                {filtered.map((c) => (
                    <Link
                        className="messageItem"
                        key={c.id}
                        to={`/messages/${c.id}`}
                        style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                        <img
                            className="messageImage"
                            src={
                                currentUser.email === c.email
                                    ? c.pfp[1]
                                    : c.pfp[0]
                            }
                            alt=""
                        />

                        <div className="messageContent">
                            <h3>
                                {currentUser.email === c.email
                                    ? c.username[1]
                                    : c.username[0]}
                            </h3>
                            <strong>{c.item}</strong>
                            <p>{c.messages?.at(-1)?.text ?? c.preview ?? ''}</p>
                        </div>

                        <div className="messageStatus">
                            <span>
                                {c.messages?.at(-1)?.time ?? c.time ?? ''}
                            </span>
                            {!c.read && <span className="messageDot"></span>}
                        </div>
                    </Link>
                ))}
            </div>

            <Link className="backHome" to="/">
                Back to Home
            </Link>
        </div>
    )
}

export default Messages
