import './Confirmation.css'
import { Link } from 'react-router-dom'

const Confirmation = (props) => {
    return (
        <div className="confirmation">
            <h1>{props.title}</h1>
            <p>{props.message}</p>
            <p>{props.info}</p>
            <nav className="confirmationButtons">
                <Link className="link" to="/" state={{ newData: props.data }}>
                    Back to Home
                </Link>
            </nav>
        </div>
    )
}

export default Confirmation
