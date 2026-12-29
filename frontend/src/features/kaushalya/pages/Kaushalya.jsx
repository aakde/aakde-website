import ServiceLayout from '../../../components/service/ServiceLayout'
import { AudienceBlock, CardsBlock, Feature } from '../../../components/service/ServiceBlocks'
import { flagship, audiences, courses, resources } from '../content'

export default function Kaushalya() {
  return (
    <ServiceLayout
      name="KAUSHALYA"
      word="कौशल्य"
      subtitle="Analytics Training & Skill Development"
      tagline="Build institutional-grade credit risk expertise."
      aboutHeading="About KAUSHALYA"
      about="KAUSHALYA (कौशल्य), meaning skill, is AAKDE’s professional development platform focused on quantitative analytics, risk analytics, data science, and programming."
    >
      <Feature {...flagship} />

      <AudienceBlock title="Who we train" items={audiences} />

      <CardsBlock
        title="Focused programs for practical skill development"
        text="Industry-oriented short-term courses designed to build practical skills in programming, data analysis, machine learning, and applied artificial intelligence."
        items={courses}
      />

      <CardsBlock title="Learning resources" items={resources} />
    </ServiceLayout>
  )
}