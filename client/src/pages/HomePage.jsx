import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <main className="landing-wrapper">
      <section className="landing-hero card">
        <div className="landing-pill">Real-Time &bull; Teacher-Paced &bull; AI-Assisted</div>
        <h1 className="landing-title">
          Interactive Classroom Quizzes, Paced Live Together
        </h1>
        <p className="landing-subtitle">
          ClassPulse keeps the whole classroom synchronized—no countdown pressure. Teachers guide
          every question live with instant response charts, while students join in seconds with a
          room code and review detailed explanations at the end.
        </p>

        <div className="landing-cta-row">
          <Link to="/join" className="btn btn-primary landing-cta-btn">
            Join Quiz
          </Link>
          {isAuthenticated ? (
            <Link to="/teacher/dashboard" className="btn btn-secondary landing-cta-btn">
              Go to Teacher Dashboard
            </Link>
          ) : (
            <Link to="/teacher/login" className="btn btn-secondary landing-cta-btn">
              Teacher Login
            </Link>
          )}
        </div>
      </section>

      <section className="landing-features-grid" aria-label="How ClassPulse works">
        <article className="card landing-feature-card">
          <div className="feature-step">01</div>
          <h2 className="feature-title">Join With a Room Code</h2>
          <p className="feature-desc">
            Students enter the 6-character code, their name, and roll number—no student accounts
            required. Refreshes keep their exact spot.
          </p>
        </article>

        <article className="card landing-feature-card">
          <div className="feature-step">02</div>
          <h2 className="feature-title">Teacher-Paced Live Flow</h2>
          <p className="feature-desc">
            One question appears at a time with live A–D response charts on the teacher screen and
            zero spoilers until everyone finishes.
          </p>
        </article>

        <article className="card landing-feature-card">
          <div className="feature-step">03</div>
          <h2 className="feature-title">Winners &amp; Instant Review</h2>
          <p className="feature-desc">
            When the quiz ends, top 5 winners are celebrated and every student sees their score,
            answers, and explanations immediately.
          </p>
        </article>
      </section>
    </main>
  );
}
