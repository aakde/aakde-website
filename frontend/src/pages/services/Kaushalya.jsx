import ServiceLayout from '../../components/service/ServiceLayout'
import { AudienceBlock, CardsBlock, Feature } from '../../components/service/ServiceBlocks'

const enquire = (program) => `/contact?topic=program&program=${encodeURIComponent(program)}`

const FLAGSHIP = 'Advanced Credit Risk & Analytics Program'
const FLAGSHIP_BROCHURE_PDF = '/brochures/Advanced_Credit_Risk_Analytics_Brochure.pdf'

export default function Kaushalya() {
  return (
    <ServiceLayout
      name="KAUSHALYA"
      word="कौशल्य"
      subtitle="Analytics Training & Skill Development"
      tagline="Build industry-ready capabilities in analytics, risk, and data science."
      aboutHeading="About KAUSHALYA"
      about="KAUSHALYA (कौशल्य), meaning skill, is AAKDE’s professional development platform focused on building industry-relevant capabilities in quantitative analytics, risk analytics, data science, and programming."
    >
      <AudienceBlock
        title="Who we train"
        items={[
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
        ]}
      />
      <Feature
        label="Flagship program"
        title={FLAGSHIP}
        text="A flagship program designed to develop practical expertise in credit risk modeling and portfolio analysis used by banks, NBFCs and fintech companies."
        facts={['200 hours', '5 months', 'Offline program', 'Industry-aligned curriculum', 'Batch size: 30']}
        cta="Enquire about this program"
        to={enquire(FLAGSHIP)}
        brochureHref={FLAGSHIP_BROCHURE_PDF}
        brochureLabel="Download brochure (PDF)"
      />
      <CardsBlock
        title="Focused programs for practical skill development"
        text="Industry-oriented short-term courses designed to build practical skills in programming, data analysis, machine learning, and applied artificial intelligence."
        items={[
          { title: 'SQL for Data Analysis', text: 'Learn to query, transform, and analyze data using SQL.', to: enquire('SQL for Data Analysis') },
          { title: 'Python Programming', text: 'Build a strong programming foundation for analytics and automation.', to: enquire('Python Programming') },
          { title: 'Excel for Data Analysis', text: 'Master data cleaning, analysis, and reporting using advanced Excel.', to: enquire('Excel for Data Analysis') },
          { title: 'Machine Learning', text: 'Develop predictive models using supervised and unsupervised techniques.', to: enquire('Machine Learning') },
          { title: 'AI Applications', text: 'Explore practical applications of artificial intelligence across industries.', to: enquire('AI Applications') },
        ]}
      />
      <CardsBlock
        title="Learning resources"
        items={[
          { title: 'Courses', text: 'Short-term programs and the flagship credit risk program, listed above.' },
          { title: 'Lecture videos', text: 'Recorded lessons for self-paced learning.', soon: true },
          { title: 'E-content', text: 'Digital study material.', soon: true },
          { title: 'Books', text: 'Books and reading lists.', soon: true },
        ]}
      />
    </ServiceLayout>
  )
}