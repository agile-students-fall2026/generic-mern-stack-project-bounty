import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './SignUp.css'

const SignUp = (props) => {
    const navigate = useNavigate()
    const [errorText, setErrorText] = useState('')
    const [next, setNext] = useState('')

    const signUp = async (e) => {
        e.preventDefault()

        if (next.length < 8)
            return setErrorText('New password must be at least 8 characters.')

        await fetch('/api/account/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fullName: e.target.elements.name.value,
                email: e.target.elements.email.value,
                password: e.target.elements.password.value,
                securityQuestion: e.target.elements.securityQuestion.value,
                securityAnswer: e.target.elements.securityAnswer.value,
            }),
        })
            .then(async (response) => {
                if (response.ok) {
                    navigate('/')
                    const userRes = await fetch('/api/account/me')
                    const user = await userRes.json()
                    props.setIsLoggedIn(true)
                    props.setCurrentUser(user)
                } else {
                    throw new Error('User with email already exists')
                }
            })
            .catch((err) => {
                console.log(err)
                setErrorText(err.toString())
            })
    }

    return (
        <div className="signUp">
            <h1 className="logo">Bounty</h1>

            <form className="signUpForm" onSubmit={signUp}>
                <div className="field">
                    <label htmlFor="name">Full Name</label>
                    <input id="name" type="text" required />
                </div>

                <div className="field">
                    <label htmlFor="email">Email</label>
                    <input id="email" type="email" required />
                </div>

                <div className="field">
                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        type="password"
                        autoComplete="on"
                        value={next}
                        onChange={(e) => setNext(e.target.value)}
                        required
                    />
                </div>

                <div className="field">
                    <label htmlFor="securityQuestion">Security Question</label>
                    <select
                        name="securityQuestion"
                        id="securityQuestion"
                        type="securityQuestion"
                    >
                        <option value="What was your first pet's name?">
                            What was your first pet's name?
                        </option>
                        <option value="What city were you born in?">
                            What city were you born in?
                        </option>
                        <option value="What was the name of your elementary school?">
                            What was the name of your elementary school?
                        </option>
                        <option value="What was your childhood nickname?">
                            What was your childhood nickname?
                        </option>
                    </select>
                    <input
                        id="securityAnswer"
                        type="securityAnswer"
                        autoComplete="on"
                        required
                    />
                </div>

                <p className="error">{errorText}</p>
                <Link to="/login">Log In</Link>

                <button className="submit" type="submit">
                    Sign Up
                </button>
            </form>
        </div>
    )
}

export default SignUp
