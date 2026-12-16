import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ProfilePicture from './ProfilePicture'
import './Profile.css'

// shows another user's profile and the posts they have up
function UserProfile() {
    const { email } = useParams()
    const navigate = useNavigate()
    const [profile, setProfile] = useState(null)
    const [error, setError] = useState('')

    useEffect(() => {
        setProfile(null)
        setError('')
        fetch(`/api/users/${encodeURIComponent(email)}/profile`)
            .then((res) => {
                if (res.status === 404) {
                    throw new Error('This user does not exist.')
                }
                if (!res.ok) {
                    throw new Error('Could not load this profile. Try again.')
                }
                return res.json()
            })
            .then((data) => setProfile(data))
            .catch((err) => setError(err.message))
    }, [email])

    const backButton = (
        <button
            type="button"
            className="profile-btn-link"
            onClick={() => navigate(-1)}
        >
            Back
        </button>
    )

    if (error) {
        return (
            <div className="profile-page">
                <p className="profile-error">{error}</p>
                {backButton}
            </div>
        )
    }

    if (!profile) {
        return <div className="profile-page">Loading profile...</div>
    }

    return (
        <div className="profile-page">
            <h1>Profile</h1>

            <div className="profile-header">
                <ProfilePicture src={profile.picture} />
                <div>
                    <h2>{profile.name}</h2>
                    <p>{profile.bio}</p>
                </div>
            </div>

            <h2>Posts ({profile.posts.length})</h2>
            {profile.posts.length === 0 && <p>No posts yet.</p>}

            <ul className="profile-post-list">
                {profile.posts.map((post) => (
                    <li key={post.id}>
                        <strong>{post.title}</strong> |{' '}
                        {post.category.charAt(0).toUpperCase() +
                            post.category.slice(1)}
                        {post.location && <p>{post.location}</p>}
                        {post.date && <p>{post.date}</p>}
                    </li>
                ))}
            </ul>

            {backButton}
        </div>
    )
}

export default UserProfile
