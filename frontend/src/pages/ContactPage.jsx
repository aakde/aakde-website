import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import useForm from '../hooks/useForm'
import useAuth from '../hooks/useAuth'
import { api } from '../lib/api'

function validate(f) {
  const e = {}
  if (!f.name.trim()) e.name = 'Enter your name.'
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.'
  if (f.mobile && !/^[0-9+\-\s]{7,15}$/.test(f.mobile)) e.mobile = 'Enter a valid mobile number.'
  if (f.message.trim().length < 10) e.message = 'Write at least 10 characters.'
  return e
}

// What the enquiry is about, taken from the link the visitor clicked: /contact?topic=ojt
const SUBJECTS = {
  ojt: 'On-the-Job Training enquiry',
  corporate: 'Corporate training enquiry',
  consulting: 'Consulting project enquiry',
  support: 'Project support enquiry',
}

export default function ContactPage() {
  const { user, isLoggedIn, ready } = useAuth()
  const location = useLocation()

  if (!ready) return <p role="status" className="p-10 text-soft">Checking your session…</p>
  if (!isLoggedIn) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search, reason: 'enquiry-login' }}
      />
    )
  }
  return <ContactForm user={user} />
}

function ContactForm({ user }) {
  const [params] = useSearchParams()
  const topic = params.get('topic') ?? 'general'
  const program = params.get('program') ?? ''
  const subject = program ? `Enquiry about ${program}` : SUBJECTS[topic] ?? ''
  const empty = {
    name: user?.name ?? '',
    email: user?.email ?? '',
    mobile: user?.phone ?? '',
    subject,
    message: '',
  }

  const { submit, props, sent, loading, formError } = useForm(empty, validate, (f) =>
    api('/enquiries', { method: 'POST', body: { ...f, topic, program } })
  )

  return (
    <AuthLayout
      title="Contact us"
      subtitle="Tell us what you are working on and we will get back to you."
      footer={
        <>
          Prefer email?{' '}
          <a href="mailto:contact@aakde.com" className="text-accent underline">contact@aakde.com</a>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field label="Name" autoComplete="name" {...props('name')} />
        <Field label="Email" type="email" autoComplete="email" {...props('email')} />
        <Field label="Mobile (optional)" type="tel" autoComplete="tel" {...props('mobile')} />
        <Field label="Subject" {...props('subject')} />
        <Field label="Message" type="textarea" {...props('message')} />
        {formError && <p role="alert" className="font-medium text-danger">{formError}</p>}
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Sending…' : 'Send message'}
        </button>
        {sent && <p role="status" className="font-medium text-success">Message sent. Thank you for reaching out.</p>}
      </form>
    </AuthLayout>
  )
}