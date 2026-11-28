import Button from '../../components/common/Button';
import { PageHeader } from '../../components/common/Navigation';

function Prose({ title, subtitle, children }) {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={title} subtitle={subtitle} />
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700 [&_h2]:mt-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-ink">
        {children}
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <Prose title="How it works" subtitle="Buying and selling on Aurobotix.">
      <h2>Buying</h2>
      <p>
        Browse verified listings and filter by brand, budget, fuel, year and city. Sign in to see full
        details, save favourites and contact sellers. Your first message reveals the seller’s phone and email
        so you can arrange an inspection.
      </p>
      <h2>Selling</h2>
      <p>
        List your car in six guided steps — vehicle, condition, features, photos, price and review. You can
        save a draft and continue later. Every new listing and every change is checked by our team before it
        goes live.
      </p>
      <h2>Completing the sale</h2>
      <p>
        Aurobotix does not handle payments. Meet the other party, inspect the car and its documents, and
        complete the transfer at your RTO. Then mark the car as sold.
      </p>
    </Prose>
  );
}

export function HelpPage() {
  const faqs = [
    [
      'Why can’t I sign in?',
      'You must verify your email first. Use “Resend verification email” on the sign-in page.',
    ],
    [
      'Why is my listing pending?',
      'An admin reviews every new listing and every edit. This usually takes less than a day.',
    ],
    [
      'Why was my listing rejected?',
      'The reason is shown in My listings. Edit the listing and submit it again.',
    ],
    [
      'How do I see the seller’s phone number?',
      'Send an enquiry from the car page; the contact details then appear.',
    ],
  ];
  return (
    <Prose title="Help & contact" subtitle="Answers to common questions.">
      {faqs.map(([q, a]) => (
        <div key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </div>
      ))}
      <h2>Contact us</h2>
      <p>Email support@aurobotix.test — we reply within one working day.</p>
    </Prose>
  );
}

export function TermsPage() {
  return (
    <Prose title="Terms of use" subtitle="Internal project — sample terms.">
      <p>
        Listings must describe real vehicles you own or are authorised to sell. Information must be accurate
        and photos must be your own.
      </p>
      <p>
        Aurobotix is a listing platform and is not a party to any sale. Buyers should inspect vehicles and
        documents before paying.
      </p>
      <p>We may remove listings or block accounts that break these rules.</p>
    </Prose>
  );
}

export function PrivacyPage() {
  return (
    <Prose title="Privacy policy" subtitle="Internal project — sample policy.">
      <p>
        We store your name, email, phone and city to run your account. Sellers’ contact details are shown only
        to buyers who send an enquiry.
      </p>
      <p>Passwords are stored as secure hashes. We do not sell personal data.</p>
    </Prose>
  );
}

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-6xl font-extrabold text-slate-300">404</p>
      <h1 className="mt-2 text-2xl font-extrabold">Page not found</h1>
      <p className="mt-1 text-sm text-slate-500">The page you’re looking for doesn’t exist.</p>
      <Button to="/" className="mt-6">
        Go home
      </Button>
    </div>
  );
}
