/**
 * UPVANTA Career Discovery Catalog (Frontend Demo Preview)
 *
 * NOTE: The current backend (Modules 1-6) does not expose /api/internships, /api/jobs,
 * or /api/trainings listing endpoints. These items are strictly marked as Frontend Demo
 * Previews in the UI. Bookmark state persists locally in localStorage, while submitting
 * applications routes directly to the real Module 3 POST /api/subscriptions/applications API.
 */

export const OPPORTUNITY_LISTINGS_LIVE = false;

export const DEMO_OPPORTUNITIES = [
  {
    id: 'opp-web-dev-intern',
    kind: 'INTERNSHIP',
    title: 'Full Stack Web Development Intern',
    company: 'CloudPulse Labs',
    companyBadge: 'CP',
    badgeColor: '#1769E0',
    location: 'Bengaluru',
    workMode: 'Work From Home',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Web Development',
    duration: '3 Months',
    durationMonths: 3,
    stipendText: '₹15,000 /month',
    stipendMonthly: 15000,
    experienceText: '0–1 years (Fresher)',
    postedLabel: '2 days ago',
    postedOrder: 1,
    skills: ['React', 'Node.js', 'REST APIs', 'MongoDB'],
    eligibility: 'Students graduating in 2025/2026/2027 or recent CS/IT graduates available for 3 months.',
    description: 'Work alongside senior product engineers to build responsive React interfaces and scalable Node.js APIs for our analytics suite.',
    responsibilities: [
      'Implement modular React UI components following Figma design specs.',
      'Integrate REST APIs and optimize client-side state management.',
      'Write unit/integration checks and participate in weekly code reviews.'
    ],
    companyInfo: 'CloudPulse Labs builds developer observability tools used by 1,200+ startups across India.'
  },
  {
    id: 'opp-data-sci-intern',
    kind: 'INTERNSHIP',
    title: 'Data Science & Analytics Intern',
    company: 'QuantMint AI',
    companyBadge: 'QM',
    badgeColor: '#7656E8',
    location: 'Mumbai',
    workMode: 'In-office',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Data Science',
    duration: '6 Months',
    durationMonths: 6,
    stipendText: '₹22,000 /month',
    stipendMonthly: 22000,
    experienceText: '0–1 years (Fresher)',
    postedLabel: '3 days ago',
    postedOrder: 2,
    skills: ['Python', 'SQL', 'Pandas', 'Machine Learning'],
    eligibility: 'B.Tech / B.Sc / M.Sc / MCA students with solid foundations in SQL and Python data pipelines.',
    description: 'Analyze user funnel telemetry, train forecasting models, and partner with growth teams on weekly experimentation.',
    responsibilities: [
      'Clean and transform structured datasets using Python and SQL.',
      'Build cohort retention dashboards and A/B test evaluations.',
      'Document model assumptions and accuracy benchmarks.'
    ],
    companyInfo: 'QuantMint AI helps fintech teams detect fraud anomalies and forecast credit risk.'
  },
  {
    id: 'opp-growth-mkt-intern',
    kind: 'INTERNSHIP',
    title: 'Digital Marketing & Content Intern',
    company: 'BrandSprout Media',
    companyBadge: 'BS',
    badgeColor: '#16A36A',
    location: 'Delhi NCR',
    workMode: 'Work From Home',
    isPartTime: true,
    fresherFriendly: true,
    category: 'Marketing',
    duration: '2 Months',
    durationMonths: 2,
    stipendText: '₹10,000 /month',
    stipendMonthly: 10000,
    experienceText: 'Open to Freshers',
    postedLabel: '4 days ago',
    postedOrder: 3,
    skills: ['SEO', 'Content Strategy', 'Social Media', 'Google Analytics'],
    eligibility: 'Any stream undergraduate or postgraduate with strong written communication skills.',
    description: 'Drive organic growth campaigns, creator partnerships, and SEO landing pages in a flexible part-time remote format.',
    responsibilities: [
      'Create weekly campaign copy for social and email channels.',
      'Monitor keyword rankings and campaign conversion metrics.',
      'Coordinate outreach with student campus ambassadors.'
    ],
    companyInfo: 'BrandSprout Media is a digital-first D2C growth agency based in Gurugram.'
  },
  {
    id: 'opp-uiux-intern',
    kind: 'INTERNSHIP',
    title: 'Product & UI/UX Design Intern',
    company: 'PixelCraft Studio',
    companyBadge: 'PC',
    badgeColor: '#F59E0B',
    location: 'Pune',
    workMode: 'Work From Home',
    isPartTime: true,
    fresherFriendly: true,
    category: 'Design',
    duration: '3 Months',
    durationMonths: 3,
    stipendText: '₹14,000 /month',
    stipendMonthly: 14000,
    experienceText: 'Portfolio required',
    postedLabel: '5 days ago',
    postedOrder: 4,
    skills: ['Figma', 'Design Systems', 'Prototyping', 'Accessibility'],
    eligibility: 'Design & engineering students with 2+ Figma UI case studies.',
    description: 'Collaborate on design tokens, interactive Figma prototypes, and usability testing across SaaS web applications.',
    responsibilities: [
      'Maintain reusable component libraries in Figma.',
      'Design responsive mobile and desktop user flows.',
      'Conduct structured usability sessions and synthesize findings.'
    ],
    companyInfo: 'PixelCraft Studio crafts clean SaaS interfaces for EdTech and FinTech brands.'
  },
  {
    id: 'opp-backend-intern',
    kind: 'INTERNSHIP',
    title: 'Backend Engineering Intern (Node.js)',
    company: 'ScaleForge Systems',
    companyBadge: 'SF',
    badgeColor: '#124DAA',
    location: 'Hyderabad',
    workMode: 'In-office',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Web Development',
    duration: '6 Months',
    durationMonths: 6,
    stipendText: '₹25,000 /month',
    stipendMonthly: 25000,
    experienceText: '0–1 years (Fresher)',
    postedLabel: '1 day ago',
    postedOrder: 0,
    skills: ['Node.js', 'Express', 'MongoDB', 'Redis'],
    eligibility: 'Final-year students available for 6-month pre-placement internship (PPO opportunity).',
    description: 'Build secure API endpoints, background job processors, and database indexes supporting high-throughput services.',
    responsibilities: [
      'Design Mongoose schemas and query optimizations.',
      'Implement authentication guards, rate limiting, and audit logs.',
      'Write automated API integration suites.'
    ],
    companyInfo: 'ScaleForge Systems delivers cloud logistics orchestration across 18 cities.'
  },
  {
    id: 'opp-sde-fresher-job',
    kind: 'JOB',
    title: 'Junior Software Engineer (Full Stack)',
    company: 'Veritas FinTech',
    companyBadge: 'VF',
    badgeColor: '#1769E0',
    location: 'Bengaluru',
    workMode: 'In-office',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Web Development',
    duration: 'Full-time',
    durationMonths: 12,
    stipendText: '₹6.5 – 8.5 LPA',
    stipendMonthly: 62500,
    experienceText: '0–1 years',
    postedLabel: '2 days ago',
    postedOrder: 1,
    skills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL'],
    eligibility: '2025/2026 B.E./B.Tech/MCA graduates with strong problem-solving and project portfolio.',
    description: 'Join our core product squad building secure payment workflows, merchant dashboards, and real-time reconciliation.',
    responsibilities: [
      'Deliver end-to-end features across React frontend and Node.js microservices.',
      'Collaborate with product managers and security reviewers.',
      'Maintain production reliability and automated test coverage.'
    ],
    companyInfo: 'Veritas FinTech powers compliant B2B collections for 4,000+ SMBs.'
  },
  {
    id: 'opp-data-analyst-job',
    kind: 'JOB',
    title: 'Associate Data Analyst',
    company: 'NovaCommerce',
    companyBadge: 'NC',
    badgeColor: '#7656E8',
    location: 'Remote',
    workMode: 'Work From Home',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Data Science',
    duration: 'Full-time',
    durationMonths: 12,
    stipendText: '₹5.5 – 7.2 LPA',
    stipendMonthly: 52000,
    experienceText: '0–2 years',
    postedLabel: '3 days ago',
    postedOrder: 2,
    skills: ['SQL', 'Python', 'Tableau', 'Excel'],
    eligibility: 'Graduates with hands-on SQL querying and BI visualization experience.',
    description: 'Turn marketplace order and retention metrics into actionable operational decisions across supply and marketing.',
    responsibilities: [
      'Own daily KPI reporting and anomaly investigation.',
      'Design SQL data marts for category managers.',
      'Partner with engineering to verify event tracking quality.'
    ],
    companyInfo: 'NovaCommerce is a fast-growing remote-first e-commerce platform.'
  },
  {
    id: 'opp-growth-assoc-job',
    kind: 'JOB',
    title: 'Performance Marketing Associate',
    company: 'LearnSphere EdTech',
    companyBadge: 'LS',
    badgeColor: '#16A36A',
    location: 'Mumbai',
    workMode: 'In-office',
    isPartTime: false,
    fresherFriendly: true,
    category: 'Marketing',
    duration: 'Full-time',
    durationMonths: 12,
    stipendText: '₹4.8 – 6.0 LPA',
    stipendMonthly: 45000,
    experienceText: '0–1 years',
    postedLabel: '6 days ago',
    postedOrder: 5,
    skills: ['Meta Ads', 'Google Ads', 'GA4', 'Copywriting'],
    eligibility: 'Graduates or MBA freshers passionate about digital acquisition and analytics.',
    description: 'Manage paid acquisition funnels, landing-page experiments, and student enrollment campaigns.',
    responsibilities: [
      'Launch and optimize search and social ad campaigns.',
      'Report weekly CAC/ROAS metrics across cohorts.',
      'Collaborate with creative designers on ad iterations.'
    ],
    companyInfo: 'LearnSphere EdTech serves over 350,000 career learners across India.'
  }
];

export const DEMO_TRAININGS = [
  {
    id: 'trn-web-dev',
    title: 'Full Stack Web Development (MERN)',
    duration: '8 Weeks',
    level: 'Beginner to Job-Ready',
    learners: '42,800+ learners',
    category: 'Web Development',
    skills: ['HTML/CSS', 'React', 'Node.js', 'MongoDB'],
    summary: 'Master modern full-stack engineering with real REST APIs, authentication, and responsive UI architecture.'
  },
  {
    id: 'trn-data-sci',
    title: 'Python & Data Science Foundations',
    duration: '6 Weeks',
    level: 'Beginner Friendly',
    learners: '31,400+ learners',
    category: 'Data Science',
    skills: ['Python', 'Pandas', 'SQL', 'Machine Learning'],
    summary: 'Learn exploratory data analysis, SQL querying, and predictive modeling with capstone datasets.'
  },
  {
    id: 'trn-digital-mkt',
    title: 'Digital Marketing & Growth Analytics',
    duration: '6 Weeks',
    level: 'Fresher Track',
    learners: '19,200+ learners',
    category: 'Marketing',
    skills: ['SEO', 'Performance Ads', 'GA4', 'Content Strategy'],
    summary: 'Build end-to-end acquisition campaigns, SEO strategies, and conversion tracking dashboards.'
  },
  {
    id: 'trn-uiux',
    title: 'Product UI/UX Design with Figma',
    duration: '5 Weeks',
    level: 'Portfolio Track',
    learners: '15,900+ learners',
    category: 'Design',
    skills: ['Figma', 'Wireframing', 'Design Systems', 'Prototyping'],
    summary: 'Create accessible design systems, prototypes, and case studies tailored for internship interviews.'
  }
];

export function getOpportunityById(id) {
  return DEMO_OPPORTUNITIES.find((item) => item.id === id) || null;
}

function bookmarkStorageKey(userId) {
  return `upvanta_saved_opportunities_${userId || 'guest'}`;
}

export function getSavedOpportunityIds(userId) {
  try {
    const raw = localStorage.getItem(bookmarkStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleSavedOpportunity(userId, oppId) {
  const existing = getSavedOpportunityIds(userId);
  const exists = existing.includes(oppId);
  const next = exists ? existing.filter((id) => id !== oppId) : [...existing, oppId];
  try {
    localStorage.setItem(bookmarkStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return { savedIds: next, isSaved: !exists };
}
