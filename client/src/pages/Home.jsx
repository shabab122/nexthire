import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  Code2,
  Palette,
  Megaphone,
  ChartNoAxesCombined,
  HeartHandshake,
  BriefcaseBusiness,
  UserRoundCheck,
  Sparkles,
  Check,
  Globe2,
  Users,
  Layers3,
} from 'lucide-react';
import { useResource, usePageTitle } from '../lib/hooks';
import { queryString } from '../lib/api';
import { Avatar, ErrorState, SkeletonCards, EmptyState } from '../components/UI';
import JobCard from '../components/JobCard';

const categoryIcons = {
  Engineering: Code2,
  Design: Palette,
  Marketing: Megaphone,
  Business: BriefcaseBusiness,
  'Data & Analytics': ChartNoAxesCombined,
  'Customer Success': HeartHandshake,
};
export default function Home() {
  usePageTitle('Find your next chapter');
  const { data, loading, error, refresh } = useResource('/jobs?featured=true&limit=6');
  const meta = useResource('/jobs/meta');
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const navigate = useNavigate();
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="hero-eyebrow">
              <span className="little-star">✳</span>A little ambition. A world of possibility.
            </div>
            <h1>
              Your next chapter
              <br />
              starts <span>here.</span>
            </h1>
            <p>
              Find work that feels right. Meet people who inspire you.
              <br className="desktop-break" /> Build a career that’s yours.
            </p>
            <form
              className="hero-search"
              onSubmit={(event) => {
                event.preventDefault();
                navigate(`/jobs?${queryString({ q, location })}`);
              }}
            >
              <label className="search-field">
                <Search size={20} />
                <input
                  aria-label="Job title, keyword, or company"
                  placeholder="Job title, keyword, or company"
                  maxLength={100}
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                />
              </label>
              <label className="search-field search-location">
                <MapPin size={20} />
                <input
                  aria-label="Job location"
                  placeholder="City or remote"
                  maxLength={100}
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                />
              </label>
              <button className="btn btn-lime" type="submit">
                Find a job
              </button>
            </form>
            <div className="popular-searches">
              <span>Popular:</span>
              {['React', 'Design', 'Marketing'].map((term) => (
                <Link to={`/jobs?q=${term}`} key={term}>
                  {term}
                </Link>
              ))}
            </div>
            <div className="hero-bottom">
              <span className="hero-avatar-stack">
                <span>AR</span>
                <span>MC</span>
                <span>TI</span>
              </span>
              <p>
                Big ambitions start with
                <br />
                <strong>one good connection.</strong>
              </p>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ring ring-one" />
            <div className="art-ring ring-two" />
            <div className="art-asterisk">✳</div>
            <div className="art-card art-profile">
              <div className="art-profile-avatar">
                <Users size={32} />
              </div>
              <span className="art-overline">A space to grow</span>
              <strong>
                Good people.
                <br />
                Great possibilities.
              </strong>
              <div className="art-profile-line">
                <Check size={15} />
                Your next chapter is waiting
              </div>
            </div>
            <div className="art-small-card art-opportunity">
              <span className="art-icon">
                <BriefcaseBusiness size={22} />
              </span>
              <div>
                <strong>
                  {meta.data ? `${meta.data.totalJobs} open roles` : 'Find your next role'}
                </strong>
                <span>A fresh start, your way</span>
              </div>
              <span className="art-spark">✦</span>
            </div>
            <div className="art-small-card art-match">
              <span className="art-check">
                <Check size={23} />
              </span>
              <div>
                <strong>Find your people</strong>
                <span>Connect. Learn. Grow.</span>
              </div>
            </div>
            <span className="art-dot dot-one" />
            <span className="art-dot dot-two" />
            <span className="art-grid" />
          </div>
        </div>
        <div className="container hero-trust">
          <span>
            For the curious.
            <br />
            <strong>And the ambitious.</strong>
          </span>
          <div>
            <Code2 />
            Build something
          </div>
          <div>
            <Palette />
            Create something
          </div>
          <div>
            <Globe2 />
            Go somewhere
          </div>
          <div>
            <Layers3 />
            Become more
          </div>
        </div>
      </section>
      <section className="section container" id="featured">
        <div className="section-heading">
          <div>
            <span className="eyebrow">THE NEXT GOOD THING</span>
            <h2>
              Featured opportunities<span className="heading-dot">.</span>
            </h2>
            <p>A few roles that could be the beginning of something great.</p>
          </div>
          <Link className="btn btn-secondary" to="/jobs">
            Explore all jobs
          </Link>
        </div>
        {loading ? (
          <SkeletonCards />
        ) : error ? (
          <ErrorState message={error} retry={refresh} />
        ) : data?.jobs.length ? (
          <div className="job-grid">
            {data.jobs.map((job) => (
              <JobCard key={job._id} job={job} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="New opportunities are on the way"
            description="Check all jobs for the latest openings, or return soon for our featured selection."
            action={
              <Link to="/jobs" className="btn btn-primary">
                Browse all jobs
              </Link>
            }
          />
        )}
      </section>
      <section className="section categories-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">FIND YOUR CORNER</span>
              <h2>What’s your thing?</h2>
              <p>Different paths. One place to find yours.</p>
            </div>
          </div>
          {meta.loading ? (
            <div className="category-grid">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="category-card skeleton" key={index} />
              ))}
            </div>
          ) : meta.error ? (
            <ErrorState message={meta.error} retry={meta.refresh} />
          ) : (
            <div className="category-grid">
              {meta.data?.categories.map((category, index) => {
                const Icon = categoryIcons[category.name];
                return (
                  <Link
                    className="category-card"
                    key={category.name}
                    to={`/jobs?${queryString({ category: category.name })}`}
                  >
                    <span className={`category-icon tone-${index % 5}`}>
                      <Icon size={24} />
                    </span>
                    <h3>{category.name}</h3>
                    <span>
                      {category.count} open {category.count === 1 ? 'role' : 'roles'}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
      <section className="section container how-section">
        <div className="how-intro">
          <span className="eyebrow">LESS SCROLLING. MORE DOING.</span>
          <h2>
            Small steps.
            <br />
            Bigger possibilities.
          </h2>
          <p>From “what’s next?” to your next opportunity. We’re here for every step.</p>
          <Link to="/register" className="btn btn-primary">
            Let’s get started
          </Link>
        </div>
        <div className="how-steps">
          <article>
            <span className="step-icon">
              <UserRoundCheck size={24} />
            </span>
            <div>
              <h3>Show up as yourself</h3>
              <p>Create your profile, share your skills, and tell your story.</p>
            </div>
          </article>
          <article>
            <span className="step-icon">
              <Search size={24} />
            </span>
            <div>
              <h3>Find work that fits</h3>
              <p>Explore opportunities by location, expertise, and the way you like to work.</p>
            </div>
          </article>
          <article>
            <span className="step-icon">
              <Sparkles size={24} />
            </span>
            <div>
              <h3>Make your next move</h3>
              <p>Apply with confidence, track your progress, and connect with your community.</p>
            </div>
          </article>
        </div>
      </section>
      <section className="container community-section">
        <div className="community-pattern" aria-hidden="true">
          ✳
        </div>
        <div>
          <span className="eyebrow">BETTER TOGETHER</span>
          <h2>
            Your network is
            <br />
            your next opportunity.
          </h2>
          <p>
            Meet curious minds, fellow builders, and the people
            <br className="desktop-break" /> who might just change your career.
          </p>
          <Link className="btn btn-lime" to="/people">
            Meet the community
          </Link>
        </div>
        <div className="community-mini-cards" aria-hidden="true">
          <div>
            <Avatar name="Maya Chen" />
            <span>
              <strong>Designers & dreamers</strong>
              <small>Fresh perspectives</small>
            </span>
            <Palette size={23} />
          </div>
          <div>
            <Avatar name="Arif Hassan" />
            <span>
              <strong>Builders & problem solvers</strong>
              <small>Shared ambitions</small>
            </span>
            <Code2 size={23} />
          </div>
          <div>
            <Avatar name="Samira Rahman" />
            <span>
              <strong>Teams & talent</strong>
              <small>Meaningful connections</small>
            </span>
            <HeartHandshake size={23} />
          </div>
        </div>
      </section>
    </>
  );
}
