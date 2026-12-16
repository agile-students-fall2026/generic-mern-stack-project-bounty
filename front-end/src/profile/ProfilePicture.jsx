const DEFAULT_PFP = '/pfps/default.svg'

function ProfilePicture({ src, size = 70 }) {
    return (
        <div className="profile-pfp" style={{ width: size, height: size }}>
            <img
                src={src || DEFAULT_PFP}
                alt="Profile"
                onError={(e) => {
                    if (!e.target.src.endsWith(DEFAULT_PFP)) {
                        e.target.src = DEFAULT_PFP
                    }
                }}
            />
        </div>
    )
}

export default ProfilePicture
