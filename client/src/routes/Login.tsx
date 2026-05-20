import styles from './Login.module.css'

export default function Login() {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div>
          <h1 className={styles.heading}>Game Music Recommender</h1>
          <p className={styles.sub}>Discover games that match your music taste</p>
        </div>
        <a href="/api/v1/auth/login" className={styles.spotifyBtn}>
          {/* Spotify logo */}
          <svg className={styles.spotifyLogo} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.516 17.313a.75.75 0 0 1-1.031.244c-2.822-1.723-6.374-2.113-10.562-1.157a.75.75 0 1 1-.334-1.462c4.579-1.045 8.507-.595 11.683 1.344a.75.75 0 0 1 .244 1.031zm1.472-3.27a.937.937 0 0 1-1.288.308c-3.228-1.984-8.15-2.56-11.97-1.401a.937.937 0 1 1-.544-1.792c4.363-1.323 9.788-.682 13.494 1.597a.937.937 0 0 1 .308 1.288zm.127-3.407C15.23 8.394 9.066 8.19 5.558 9.243a1.125 1.125 0 1 1-.652-2.154c4.048-1.226 10.776-1 15.03 1.627a1.125 1.125 0 0 1-1.82 1.91z"/>
          </svg>
          Login with Spotify
        </a>
      </div>
    </div>
  )
}
