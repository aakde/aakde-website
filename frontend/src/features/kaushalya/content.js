const enquire = (program) => `/contact?topic=program&program=${encodeURIComponent(program)}`
const course = (title, text) => ({ title, text, to: enquire(title) })

const FLAGSHIP = 'Advanced Credit Risk & Analytics Program'
const BROCHURE = 'Advanced_Credit_Risk_Analytics_Brochure.pdf'

export const flagship = {
  label: 'Flagship program',
  title: FLAGSHIP,
  text: 'Structured credit risk mastery covering underwriting, scorecards, PD/LGD/EAD, IFRS 9 & ECL, model validation, stress testing, and MLOps—led by a trainer with 10+ years of risk experience (SET qualified in Mathematical Sciences).',
  facts: ['200 hours', '5 months', 'Offline program', 'Batch size: 30', '5-phase curriculum', 'Mock interviews & guest lectures'],
  cta: 'Enquire about this program',
  to: enquire(FLAGSHIP),
  brochureHref: `/brochures/${BROCHURE}`,
  brochureFilename: BROCHURE,
}

export const audiences = [
  {
    label: 'For students',
    title: 'On-the-Job Training (OJT)',
    text: 'Hands-on training that helps students apply analytics skills to practical work.',
    points: ['Practical, hands-on learning', 'Built for students starting out in analytics', 'Enquire for the current batch details'],
    cta: 'Enquire about OJT',
    to: '/contact?topic=ojt',
  },
  {
    label: 'For organizations',
    title: 'Corporate Training',
    text: 'Training programs for teams and organizations to build practical analytics skills.',
    points: ['Data Analytics', 'Python Programming'],
    cta: 'Enquire about corporate training',
    to: '/contact?topic=corporate',
  },
]

export const courses = [
  course('SQL for Data Analysis', 'Learn to query, transform, and analyze data using SQL.'),
  course('Python Programming', 'Build a strong programming foundation for analytics and automation.'),
  course('Excel for Data Analysis', 'Master data cleaning, analysis, and reporting using advanced Excel.'),
  course('Machine Learning', 'Develop predictive models using supervised and unsupervised techniques.'),
  course('AI Applications', 'Explore practical applications of artificial intelligence across industries.'),
  { title: 'Not sure which course?', text: 'Tell us your goals and ask which program suits you.', to: '/contact?topic=program', cta: 'Talk to us' },
]

export const resources = [
  { title: 'E-content', text: 'Scientific Python and Data Skills e-book. Login required.', to: '/ebooks/scientific-python', cta: 'Read e-book' },
  { title: 'Lecture videos', text: 'Recorded lessons for self-paced learning.', soon: true },
  { title: 'Books', text: 'Books and reading lists.', soon: true },
]