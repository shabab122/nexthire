import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { User } from './models/User.js';
import { Job } from './models/Job.js';
import { Application } from './models/Application.js';
import { Notification } from './models/Notification.js';
import { Company } from './models/Company.js';
import { companySlug } from './lib/companies.js';

const companies = [
  'Northstar Studio',
  'Orbit Labs',
  'Luma Digital',
  'Greenline',
  'Paperplane',
  'Kinfolk',
  'Fieldwork',
  'Monograph',
];
export async function seedDemo() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Demo seeding is disabled in production.');
  async function person(email, password, data) {
    const existing = await User.findOne({ email });
    if (existing) return existing;
    return User.create({ email, passwordHash: await bcrypt.hash(password, 12), ...data });
  }
  const candidate = await person('candidate@example.com', 'Candidate123!', {
    name: 'Alex Morgan',
    role: 'candidate',
    headline: 'Frontend developer · Building thoughtful digital experiences',
    location: 'Dhaka, Bangladesh',
    bio: 'I enjoy turning complex problems into simple, accessible interfaces. Currently exploring React and full-stack development.',
    skills: ['React', 'JavaScript', 'CSS'],
    candidateProfile: {
      education: [
        {
          institution: 'Example University',
          degree: 'BSc in Computer Science',
          fieldOfStudy: 'Software Engineering',
          startDate: '2023-01',
          endDate: '',
          current: true,
          description: 'Fictional local demo education entry.',
        },
      ],
      experience: [
        {
          company: 'Example Product Studio',
          title: 'Frontend Development Intern',
          location: 'Dhaka, Bangladesh',
          startDate: '2025-01',
          endDate: '2025-06',
          current: false,
          description:
            'Built accessible interfaces and worked with a collaborative product team. Fictional demo experience.',
        },
      ],
      projects: [
        {
          title: 'A thoughtful job portal',
          description:
            'A fictional React project that connects people with practical opportunities.',
          url: 'https://example.com',
          technologies: ['React', 'JavaScript'],
        },
      ],
      certifications: [
        {
          name: 'Web Development Foundations',
          issuer: 'Example Learning',
          issueDate: '2024-09',
          credentialId: 'DEMO-001',
          credentialUrl: 'https://example.com',
        },
      ],
    },
    discoverable: true,
  });
  const recruiter = await person('recruiter@example.com', 'Recruiter123!', {
    name: 'Samira Rahman',
    role: 'recruiter',
    company: 'Northstar Studio',
    recruiterVerification: { status: 'verified', adminNote: 'Fictional local demo account.' },
    headline: 'Helping good people find meaningful work',
    location: 'Dhaka, Bangladesh',
    bio: 'Recruiting across engineering, design, and business. Let’s build something that matters.',
    discoverable: true,
    skills: ['Recruiting', 'People operations'],
  });
  const admin = await person('admin@example.com', 'Admin123!', {
    name: 'Taylor Brooks',
    role: 'admin',
    headline: 'Keeping good opportunities within reach',
    discoverable: false,
  });
  const companyProfiles = [];
  for (const [index, name] of companies.entries()) {
    companyProfiles.push(
      await Company.findOneAndUpdate(
        { demoSeedKey: 'company-' + index },
        {
          $setOnInsert: {
            name,
            slug: companySlug(name),
            owner: recruiter._id,
            members: [{ user: recruiter._id, role: 'owner' }],
            tagline: 'Good people. Work that matters.',
            description:
              'A fictional company for the NextHire local demo. We build thoughtful digital products with a collaborative team, room to learn and a focus on meaningful work.',
            industry: index % 2 === 0 ? 'Technology & Design' : 'Software & Services',
            size: '11–50',
            location: 'Dhaka, Bangladesh',
            foundedYear: 2020 + (index % 4),
            benefits: ['Flexible working hours', 'Learning budget', 'Supportive team culture'],
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      ),
    );
  }
  const team = [
    [
      'Maya Chen',
      'Product designer · Systems that feel human',
      'Singapore',
      ['Figma', 'Design systems'],
    ],
    [
      'Arif Hassan',
      'Full-stack engineer · React & Node.js',
      'Chattogram, Bangladesh',
      ['React', 'Node.js', 'MongoDB'],
    ],
    [
      'Olivia Reed',
      'Brand strategist & creative problem solver',
      'London, United Kingdom',
      ['Marketing', 'Strategy'],
    ],
    [
      'Tanvir Ahmed',
      'Data analyst · Finding the story in numbers',
      'Dhaka, Bangladesh',
      ['SQL', 'Python', 'Analytics'],
    ],
    [
      'Nadia Islam',
      'Customer success specialist',
      'Sylhet, Bangladesh',
      ['Communication', 'Customer success'],
    ],
    [
      'Daniel Park',
      'Software engineer · Always learning',
      'Remote',
      ['TypeScript', 'Testing', 'React'],
    ],
  ];
  for (const [index, [name, headline, location, skills]] of team.entries()) {
    await person(`community${index + 1}@example.com`, randomBytes(24).toString('hex'), {
      name,
      role: 'candidate',
      headline,
      location,
      skills,
      discoverable: true,
      bio: 'Open to connecting with people who enjoy learning, collaborating, and doing meaningful work.',
    });
  }
  const rows = [
    [
      'Frontend Developer',
      0,
      'Engineering',
      'Full-time',
      'Hybrid',
      'Mid level',
      65000,
      95000,
      'BDT',
      ['React', 'JavaScript', 'CSS'],
    ],
    [
      'Product Designer',
      1,
      'Design',
      'Full-time',
      'Remote',
      'Mid level',
      75000,
      110000,
      'BDT',
      ['Figma', 'UI/UX', 'Prototyping'],
    ],
    [
      'Digital Marketing Specialist',
      2,
      'Marketing',
      'Full-time',
      'On-site',
      'Entry level',
      35000,
      55000,
      'BDT',
      ['SEO', 'Content', 'Analytics'],
    ],
    [
      'Full Stack Engineer',
      3,
      'Engineering',
      'Full-time',
      'Remote',
      'Senior level',
      100000,
      160000,
      'BDT',
      ['Node.js', 'React', 'MongoDB'],
    ],
    [
      'Business Development Associate',
      4,
      'Business',
      'Full-time',
      'Hybrid',
      'Entry level',
      40000,
      65000,
      'BDT',
      ['Sales', 'Communication', 'Strategy'],
    ],
    [
      'Data Analyst',
      5,
      'Data & Analytics',
      'Full-time',
      'Hybrid',
      'Mid level',
      60000,
      90000,
      'BDT',
      ['SQL', 'Python', 'Tableau'],
    ],
    [
      'Customer Success Associate',
      6,
      'Customer Success',
      'Part-time',
      'Remote',
      'Entry level',
      25000,
      40000,
      'BDT',
      ['Communication', 'CRM', 'Support'],
    ],
    [
      'Brand Designer',
      7,
      'Design',
      'Contract',
      'Remote',
      'Mid level',
      1800,
      2500,
      'USD',
      ['Branding', 'Illustrator', 'Typography'],
    ],
    [
      'Software Engineering Intern',
      1,
      'Engineering',
      'Internship',
      'On-site',
      'Entry level',
      18000,
      25000,
      'BDT',
      ['JavaScript', 'Git', 'Problem solving'],
    ],
    [
      'Content Strategist',
      4,
      'Marketing',
      'Contract',
      'Remote',
      'Mid level',
      1200,
      1900,
      'USD',
      ['Writing', 'SEO', 'Research'],
    ],
    [
      'Operations Associate',
      3,
      'Business',
      'Full-time',
      'On-site',
      'Entry level',
      35000,
      50000,
      'BDT',
      ['Operations', 'Excel', 'Collaboration'],
    ],
    [
      'Analytics Engineering Intern',
      6,
      'Data & Analytics',
      'Internship',
      'Hybrid',
      'Entry level',
      20000,
      30000,
      'BDT',
      ['SQL', 'Python', 'Data modeling'],
    ],
  ];
  const jobs = [];
  for (const [
    index,
    [
      title,
      companyIndex,
      category,
      type,
      workMode,
      experience,
      salaryMin,
      salaryMax,
      currency,
      skills,
    ],
  ] of rows.entries()) {
    const deadline = new Date();
    deadline.setUTCDate(deadline.getUTCDate() + 30 + index);
    deadline.setUTCHours(0, 0, 0, 0);
    const job = await Job.findOneAndUpdate(
      { demoSeedKey: `nexthire-job-${index + 1}` },
      {
        $setOnInsert: {
          title,
          company: companies[companyIndex],
          companyId: companyProfiles[companyIndex]._id,
          category,
          type,
          workMode,
          experience,
          salaryMin,
          salaryMax,
          currency,
          salaryPeriod: 'month',
          skills,
          location:
            workMode === 'Remote'
              ? 'Remote / Bangladesh'
              : index % 3 === 0
                ? 'Chattogram, Bangladesh'
                : 'Dhaka, Bangladesh',
          description: `We are looking for a thoughtful ${title.toLowerCase()} to join ${companies[companyIndex]}. You will work with a small, collaborative team to solve meaningful problems and create work you can be proud of. We value curiosity, clear communication, and a willingness to learn. Your ideas will help shape the way our team works and the experiences we deliver.`,
          responsibilities: [
            'Collaborate with a supportive cross-functional team on projects from idea to delivery.',
            'Own your work, communicate progress, and contribute to continuous improvements.',
            `Use your ${skills[0]} skills to deliver practical, high-quality solutions.`,
          ],
          requirements: [
            `Practical experience or a strong project portfolio in ${skills.slice(0, 2).join(' and ')}.`,
            'Clear communication, curiosity, and a collaborative approach to problem solving.',
            'A commitment to reliable work and thoughtful attention to detail.',
          ],
          benefits: [
            'Flexible working hours',
            'Learning and development support',
            'Supportive team culture',
            'Paid time off',
          ],
          deadline,
          featured: index < 6,
          status: 'open',
          recruiter: recruiter._id,
        },
      },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    );
    jobs.push(job);
  }
  await Application.updateOne(
    { job: jobs[8]._id, candidate: candidate._id },
    {
      $setOnInsert: {
        recruiter: recruiter._id,
        status: 'reviewing',
        resumeUrl: 'https://example.com/demo-resume.pdf',
        coverLetter:
          'This is a clearly labeled sample application for the local demo. I enjoy solving practical problems with JavaScript and would love to bring my curiosity and teamwork to your engineering team.',
      },
    },
    { upsert: true },
  );
  await Notification.updateOne(
    { recipient: candidate._id, eventKey: 'demo:welcome:v1.2' },
    {
      $setOnInsert: {
        recipient: candidate._id,
        eventKey: 'demo:welcome:v1.2',
        group: 'applications',
        title: 'Your next chapter starts here',
        message:
          'This is a sample notification for the local demo. Your real application and connection updates appear here too.',
        actionUrl: '/dashboard/applications',
        email: { status: 'disabled', attempts: 0 },
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
  return { candidate, recruiter, admin, jobs };
}
