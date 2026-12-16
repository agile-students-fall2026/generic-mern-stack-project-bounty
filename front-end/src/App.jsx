import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import './App.css'
import NewPost from './NewPost'
import EditPost from './EditPost'
import Home from './Home'
import Notifications from './Notifications'
import Messages from './Messages'
import PrivateChat from './PrivateChat'
import BountyChoice from './BountyChoice'
import Profile from './profile/Profile'
import UserProfile from './profile/UserProfile'
import PostHistory from './profile/PostHistory'
import AccountSettings from './profile/AccountSettings'
import Login from './Login'
import SignUp from './SignUp'
import ForgotPassword from './ForgotPassword'

function App() {
    const [openMenu, setOpenMenu] = useState(false)
    const [postsData, setPostsData] = useState([])
    const [curr, setCurr] = useState(-1)
    const [isLoggedIn, setIsLoggedIn] = useState(false)
    const [conversations, setConversations] = useState([])
    const [notifications, setNotifications] = useState([])
    const [currentUser, setCurrentUser] = useState(null)
    const [authLoading, setAuthLoading] = useState(true)

    useEffect(() => {
        fetch('/api/account/me')
            .then(async (res) => {
                if (!res.ok) {
                    setIsLoggedIn(false)
                    setCurrentUser(null)
                    return
                }
                const user = await res.json()
                setCurrentUser(user)
                setIsLoggedIn(true)
            })
            .catch((err) => {
                console.error(err)
                setIsLoggedIn(false)
                setCurrentUser(null)
            })
            .finally(() => setAuthLoading(false))
    }, [])

    useEffect(() => {
        if (authLoading) {
            return
        }

        if (isLoggedIn) {
            fetchPosts()
            fetchConversations()

            fetch('/api/notifications')
                .then((res) => res.json())
                .then((data) => setNotifications(data))
                .catch((err) => console.error(err))
        }
    }, [isLoggedIn, authLoading])

    // used so that bountyChoice can update back-end of posts
    const fetchPosts = () => {
        fetch('/api/posts')
            .then((res) => {
                if (!res.ok) throw new Error('Failed to fetch posts')
                return res.json()
            })
            .then((data) => {
                setPostsData(data)
            })
            .catch((err) => console.error(err))
    }

    // loads the chats from the back-end
    const fetchConversations = () => {
        fetch('/api/conversations')
            .then((res) => {
                if (!res.ok) throw new Error('Failed to fetch conversations')
                return res.json()
            })
            .then((data) => setConversations(data))
            .catch((err) => console.error(err))
    }

    const toggle = () => {
        setOpenMenu((prev) => !prev)
    }

    const close = () => {
        setOpenMenu(false)
    }

    const handleLogo = () => {
        setOpenMenu(false)
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        })
    }

    // starts a chat about a post on the back-end, or gets the one that already exists
    const startConversation = async (post) => {
        const res = await fetch('/api/conversations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                postId: post.id,
                email: post.email,
                username: [post.username, currentUser.name],
                pfp: [post.pfp, currentUser.picture],
                item: post.title,
                location: post.location,
                includeBounty: post.includeBounty,
                bounty: post.bounty,
                email: post.email,
            }),
        })
        if (!res.ok) throw new Error('Failed to start conversation')
        const convo = await res.json()
        setConversations((prev) => [
            convo,
            ...prev.filter((c) => String(c.id) !== String(convo.id)),
        ])
        return convo.id
    }

    // saves a message on the back-end, then adds it to the chat on screen
    const sendMessage = async (formData) => {
        const sender = currentUser.email
        const text = formData.get('text')
        if (!text.trim()) return
        const convoId = formData.get('id')
        formData.append('sender', sender)
        const res = await fetch(`/api/conversations/${convoId}/messages`, {
            method: 'POST',
            body: formData,
        })
        if (!res.ok) throw new Error('Failed to send message')
        const message = await res.json()

        setConversations((prev) => {
            const convo = prev.find((c) => String(c.id) === String(convoId))
            if (!convo) return prev
            return [
                {
                    ...convo,
                    read: true,
                    messages: [...convo.messages, message],
                },
                ...prev.filter((c) => String(c.id) !== String(convoId)),
            ]
        })
    }

    // wait until we know who is logged in, so pages don't load without a user
    if (authLoading) {
        return <p>Loading...</p>
    }

    return (
        <>
            <Router>
                {isLoggedIn && (
                    <nav className="nav">
                        <Link
                            onClick={handleLogo}
                            className="nav-logo"
                            to="/"
                            style={{ textDecoration: 'none' }}
                        >
                            Bounty
                        </Link>
                        <button className="sidemenu" onClick={toggle}>
                            Menu
                        </button>
                    </nav>
                )}
                {openMenu && (
                    <ul className="open-sidemenu" onClick={close}>
                        <li>
                            <Link
                                onClick={toggle}
                                className="nav-link"
                                to="/new-post"
                                style={{ textDecoration: 'none' }}
                            >
                                New Post
                            </Link>
                        </li>
                        <li>
                            <Link
                                onClick={toggle}
                                className="nav-link"
                                to="/messages"
                                style={{ textDecoration: 'none' }}
                            >
                                Messages
                            </Link>
                        </li>
                        <li>
                            <Link
                                onClick={toggle}
                                className="nav-link"
                                to="/notifications"
                                style={{ textDecoration: 'none' }}
                            >
                                Notifications
                            </Link>
                        </li>
                        <li>
                            <Link
                                onClick={toggle}
                                className="nav-link"
                                to="/profile"
                                style={{ textDecoration: 'none' }}
                            >
                                Profile
                            </Link>
                        </li>
                    </ul>
                )}
                {openMenu && <div id="close-sidemenu" onClick={close}></div>}

                <Routes>
                    <Route
                        path="/"
                        element={
                            <Home
                                currentUser={currentUser}
                                isLoggedIn={isLoggedIn}
                                postsData={postsData}
                                curr={curr}
                                setCurr={setCurr}
                                startConversation={startConversation}
                                authLoading={authLoading}
                            />
                        }
                    />
                    <Route
                        path="/new-post"
                        element={
                            <NewPost
                                setCurrentUser={setCurrentUser}
                                currentUser={currentUser}
                                postsData={postsData}
                                setPostsData={setPostsData}
                            />
                        }
                    />
                    <Route
                        path="/edit-post/:id"
                        element={
                            <EditPost
                                setCurrentUser={setCurrentUser}
                                currentUser={currentUser}
                                fetchPosts={fetchPosts}
                                postsData={postsData}
                                setPostsData={setPostsData}
                                curr={curr}
                            />
                        }
                    />
                    <Route
                        path="/resolve-post/:id"
                        element={
                            <BountyChoice
                                currentUser={currentUser}
                                conversations={conversations}
                                fetchConversations={fetchConversations}
                                fetchPosts={fetchPosts}
                                postsData={postsData}
                                setPostsData={setPostsData}
                                curr={curr}
                            />
                        }
                    />
                    <Route
                        path="/notifications"
                        element={
                            <Notifications
                                notifications={notifications}
                                setNotifications={setNotifications}
                            />
                        }
                    />
                    <Route
                        path="/messages"
                        element={
                            <Messages
                                currentUser={currentUser}
                                conversations={conversations}
                                setConversations={setConversations}
                            />
                        }
                    />
                    <Route
                        path="/messages/:id"
                        element={
                            <PrivateChat
                                currentUser={currentUser}
                                setCurrentUser={setCurrentUser}
                                conversations={conversations}
                                setConversations={setConversations}
                                sendMessage={sendMessage}
                            />
                        }
                    />
                    <Route
                        path="/profile"
                        element={
                            <Profile
                                setCurrentUser={setCurrentUser}
                                setIsLoggedIn={setIsLoggedIn}
                            />
                        }
                    />
                    <Route path="/users/:email" element={<UserProfile />} />
                    <Route
                        path="/profile/posts"
                        element={
                            <PostHistory
                                currentUser={currentUser}
                                postsData={postsData}
                            />
                        }
                    />
                    <Route
                        path="/profile/settings"
                        element={<AccountSettings />}
                    />
                    <Route
                        path="/login"
                        element={
                            <Login
                                setIsLoggedIn={setIsLoggedIn}
                                setCurrentUser={setCurrentUser}
                            />
                        }
                    />
                    <Route
                        path="/signup"
                        element={
                            <SignUp
                                setIsLoggedIn={setIsLoggedIn}
                                setCurrentUser={setCurrentUser}
                            />
                        }
                    />
                    <Route
                        path="/forgotpassword"
                        element={
                            <ForgotPassword setIsLoggedIn={setIsLoggedIn} />
                        }
                    />
                </Routes>
            </Router>
        </>
    )
}

export default App
