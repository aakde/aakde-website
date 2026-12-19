import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import ServiceLayout from '../../../components/service/ServiceLayout'
import { CardsBlock } from '../../../components/service/ServiceBlocks'
import MockTests from '../components/MockTests'
import useAuth from '../../../hooks/useAuth'

const BACK_TO_TESTS = { from: '/services/sarav#tests' }

export default function Sarav() {
  const { isLoggedIn, ready } = useAuth()
  const { hash } = useLocation()

  // After sign-in the URL ends with #tests, so scroll to the tests section.
  // The short delay lets ScrollToTop finish first.
  useEffect(() => {
    if (hash !== '#tests') return
    const t = setTimeout(() => {
      document.getElementById('tests')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 200)
    return () => clearTimeout(t)
  }, [hash])

  return (
    <ServiceLayout
      name="SARAV"
      word="सराव"
      subtitle="Mock tests for statistics, data science and competitive exams"
      tagline="Practice with purpose. Perform with confidence."
      ctas={
        ready && !isLoggedIn
          ? [
              { label: 'Register', to: '/register', state: BACK_TO_TESTS },
              { label: 'Sign in', to: '/login', ghost: true, state: BACK_TO_TESTS },
            ]
          : undefined
      }
      aboutHeading="About SARAV"
      about="SARAV (सराव) means practice. Pick an exam, read its guide, then try a demo mock test."
    >
      <CardsBlock
        title="How SARAV works"
        items={[
          { title: 'Choose an exam', text: 'Open an exam to read its pattern and how to prepare.' },
          { title: 'Take the demo test', text: 'Start a timed 20-minute demo with a question palette.' },
          { title: 'Review your result', text: 'See your score and an answer key with explanations.' },
        ]}
      />
      <div id="tests" className="scroll-mt-24">
        <MockTests />
      </div>
    </ServiceLayout>
  )
}