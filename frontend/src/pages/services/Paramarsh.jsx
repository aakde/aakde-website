import ServiceLayout from '../../components/service/ServiceLayout'
import { AudienceBlock, CardsBlock, Feature, ListBlock } from '../../components/service/ServiceBlocks'

export default function Paramarsh() {
  return (
    <ServiceLayout
      name="PARAMARSH"
      word="परामर्श"
      subtitle="Analytics Consulting Services"
      tagline="Quantitative solutions for risk, forecasting, and high-stakes decisions."
      aboutHeading="About PARAMARSH"
      about="We partner with risk, finance, and operations teams to build auditable statistical models, backtested forecasts, and clear governance documentation."
    >
      <Feature
        label="Flagship Scope"
        title="Credit Risk & Scorecard Advisory"
        text="End-to-end support across PD/LGD/EAD modeling, vintage and PSI/CSI monitoring, and validation memos tailored for lending and portfolio teams."
        facts={['Privacy-first workflows', 'Reproducible pipelines', 'Validation documentation']}
        cta="Request a scoping call"
        to="/contact?topic=paramarsh"
      />

      <ListBlock
        title="Consulting areas"
        items={[
          'Credit Risk Modeling — PD, LGD & EAD scorecards, segmentation, and Gini/KS validation',
          'Probability of Default Estimation — calibration across thin-file cohorts and cycle shifts',
          'Predictive Analytics — churn, fraud, and conversion models with drift monitoring',
          'Forecasting Models — demand, cash-flow, and collections projections with intervals',
          'Portfolio Risk Analysis — concentration limits, stress testing, and sensitivity runs',
        ]}
      />

      <ListBlock
        title="Engagement approach"
        ordered
        items={[
          'Problem Assessment — data audit, target definition, and KPI alignment',
          'Solution Design — modeling spec, validation criteria, and governance sign-off',
          'Model Development — reproducible code, backtesting, and technical notes',
          'Implementation Support — SQL/API handoff, QA checks, and team walkthroughs',
          'Ongoing Advisory — stability reviews, recalibration triggers, and executive briefs',
        ]}
      />

      <AudienceBlock
        title="How we engage"
        items={[
          {
            label: 'Diagnostic',
            title: 'Model & Data Audit',
            text: 'Fixed-scope review of existing scorecards, leakage risks, and data readiness.',
            points: ['Feature & target audit', 'Stability & calibration readout', 'Prioritized remediation roadmap'],
            cta: 'Book an audit',
            to: '/contact?topic=paramarsh-audit',
          },
          {
            label: 'Build & Advisory',
            title: 'Custom Modeling Sprint',
            text: 'Targeted development or ongoing retainer for teams shipping production risk models.',
            points: ['Validated modeling pipeline', 'Documentation & handover', 'Quarterly recalibration support'],
            cta: 'Scope a sprint',
            to: '/contact?topic=paramarsh-sprint',
          },
        ]}
      />

      <CardsBlock
        title="Insights"
        items={[
          {
            title: 'Use cases',
            text: 'Retail underwriting cutoffs, collections triage, and cash-flow forecasting.',
            meta: 'Brief on request',
            to: '/contact?topic=paramarsh-brief',
            cta: 'Request brief',
          },
          { title: 'Case studies', text: 'Anonymized validation summaries and rollout constraints.', soon: true },
          { title: 'White papers', text: 'Notes on recalibration, reject inference, and stress testing.', soon: true },
          { title: 'Blogs', text: 'Short field notes on leakage checks and monitoring.', soon: true },
        ]}
      />
    </ServiceLayout>
  )
}