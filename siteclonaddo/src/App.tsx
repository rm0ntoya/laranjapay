import Navbar from './sections/Navbar'
import Hero from './sections/Hero'
import WhatsInside from './sections/WhatsInside'
import FeatureBento from './sections/FeatureBento'
import Testimonials from './sections/Testimonials'
import Showcase from './sections/Showcase'
import GetStarted from './sections/GetStarted'
import FeeComparison from './sections/FeeComparison'
import Jester from './sections/Jester'
import PokerBanner from './sections/PokerBanner'
import Partnership from './sections/Partnership'
import BoldStatement from './sections/BoldStatement'
import FinalCTA from './sections/FinalCTA'
import Footer from './sections/Footer'

export default function App() {
  return (
    <main className="min-h-screen bg-[#050505]">
      <Navbar />
      <Hero />
      <WhatsInside />
      <FeatureBento />
      <Testimonials />
      <Showcase />
      <GetStarted />
      <FeeComparison />
      <Jester />
      <PokerBanner />
      <Partnership />
      <BoldStatement />
      <FinalCTA />
      <Footer />
    </main>
  )
}
