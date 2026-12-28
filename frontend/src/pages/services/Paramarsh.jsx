import { Link } from 'react-router-dom'
import ServiceLayout from '../../components/service/ServiceLayout'
import { AudienceBlock, Feature, ListBlock } from '../../components/service/ServiceBlocks'
import SectionHead from '../../components/SectionHead'

const CTA = 'Book a scoping call'
const CONTACT = '/contact?topic=paramarsh'

// Confirm each answer matches how you actually work before publishing.
const FAQS = [
  ['Do you need access to customer identifiers?', 'Modelling rarely needs names or contact details. We agree which fields to mask or remove before any data is shared.'],
  ['What do we receive at the end?', 'The deliverables are agreed at scoping, and typically include model code, technical notes and validation documentation.'],
  ['What should we bring to the first call?', 'The portfolio or product in question, the decision you want to improve, and a rough view of the data you hold. No data files are needed.'],
]

export default function Paramarsh() {
  return (
    <ServiceLayout
      name="PARAMARSH"
      word="परामर्श"
      subtitle="Credit risk and analytics consulting"
      tagline="Scorecards, PD/LGD/EAD models and portfolio monitoring for banks, NBFCs and fintechs."
      ctas={[{ label: CTA, to: CONTACT }]}
      aboutHeading="Models you can explain to a validator"
      about="We help lending teams build, check and monitor risk models, with reproducible code and documentation that shows how each decision was reached."
    >
      <ListBlock
        title="When teams call us"
        items={[
          'Approval cut-offs no longer match the risk you see in newer vintages',
          'A scorecard is drifting and nobody has agreed when to recalibrate it',
          'Thin-file applicants are hard to score with confidence',
          'Model documentation is not ready for validation or audit review',
        ]}
      />

      <Feature
        label="Core service"
        title="Credit risk and scorecard advisory"
        text="PD, LGD and EAD modelling, segmentation and calibration, with Gini/KS validation, vintage analysis and PSI/CSI monitoring."
        facts={['Reproducible pipelines', 'Validation documentation', 'Monitoring triggers']}
        cta={CTA}
        to={CONTACT}
      />

      {/* Confirm with the founder. These are past employers, not clients. */}
      <SectionHead label="Who you work with" title="Suresh Parit, Founder" mb="mb-0">
        Over 10 years in credit risk, model risk and data science, with prior roles at Kotak Mahindra Bank,
        Kotak Life Insurance, Bajaj Finserv, Axis Bank and CRISIL.
      </SectionHead>

      <AudienceBlock
        title="Ways to start"
        items={[
          {
            label: 'Fixed scope',
            title: 'Model and data audit',
            text: 'A review of your existing scorecards, leakage risks and data readiness.',
            points: ['Feature and target audit', 'Stability and calibration readout', 'Prioritised fix list'],
            cta: 'Ask about an audit',
            to: '/contact?topic=paramarsh-audit',
          },
          {
            label: 'Sprint or retainer',
            title: 'Model build and support',
            text: 'Development or ongoing advice for teams putting risk models into production.',
            points: ['Validated modelling pipeline', 'Documentation and handover', 'Recalibration support'],
            cta: 'Ask about a sprint',
            to: '/contact?topic=paramarsh-sprint',
          },
        ]}
      />

      <ListBlock
        title="How a project runs"
        ordered
        items={[
          'Assess: audit the data, define the target and agree KPIs',
          'Design: set the model spec, validation criteria and sign-off',
          'Build: develop, backtest and document the model',
          'Implement: hand over SQL or API logic, run QA and train your team',
          'Monitor: review stability and recalibrate when triggers are met',
        ]}
      />

      <ListBlock
        title="Also available"
        items={[
          'Portfolio stress testing, concentration limits and sensitivity runs',
          'Fraud, churn and conversion models with drift monitoring',
          'Demand, cash-flow and collections forecasting',
        ]}
      />

      <div className="grid gap-4">
        <h2 className="font-display text-2xl font-bold">Common questions</h2>
        {FAQS.map(([q, a]) => (
          <details key={q} className="border-b border-current/15 pb-4">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-2 max-w-prose">{a}</p>
          </details>
        ))}
      </div>

      <div className="grid justify-items-start gap-4">
        <h2 className="font-display text-2xl font-bold">Have a model or portfolio question?</h2>
        <Link to={CONTACT} className="btn btn-primary">{CTA}</Link>
      </div>
    </ServiceLayout>
  )
}