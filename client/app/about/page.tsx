export default function AboutPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-8">About PipelineHub</h1>
          
          <div className="prose prose-blue max-w-none">
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Our Mission</h2>
              <p className="text-gray-700 mb-4">
                PipelineHub is on a mission to democratize AI-powered content creation. We believe that powerful automation tools should be accessible to everyone, from individual creators to large enterprises.
              </p>
              <p className="text-gray-700 mb-4">
                Our platform provides cutting-edge AI pipelines that help you create content faster, more efficiently, and at scale—all with transparent, token-based pricing.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">What We Offer</h2>
              <div className="grid md:grid-cols-3 gap-6 mb-6">
                <div className="bg-blue-50 p-6 rounded-lg">
                  <div className="text-4xl mb-3">📝</div>
                  <h3 className="font-bold text-gray-900 mb-2">Script Generation</h3>
                  <p className="text-gray-600 text-sm">
                    AI-powered YouTube script generation with research, writing, and image prompts.
                  </p>
                </div>
                <div className="bg-green-50 p-6 rounded-lg">
                  <div className="text-4xl mb-3">🎙️</div>
                  <h3 className="font-bold text-gray-900 mb-2">Voice Cloning</h3>
                  <p className="text-gray-600 text-sm">
                    Clone any voice from audio samples and generate natural-sounding speech.
                  </p>
                </div>
                <div className="bg-purple-50 p-6 rounded-lg">
                  <div className="text-4xl mb-3">🎬</div>
                  <h3 className="font-bold text-gray-900 mb-2">Video Creation</h3>
                  <p className="text-gray-600 text-sm">
                    Generate complete videos with voiceovers, visuals, and effects automatically.
                  </p>
                </div>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Why Choose PipelineHub?</h2>
              <div className="space-y-4">
                <div className="flex items-start">
                  <div className="text-2xl mr-4">✅</div>
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Transparent Pricing</h3>
                    <p className="text-gray-600">
                      Pay only for what you use with our token-based system. No hidden fees, no surprises.
                    </p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="text-2xl mr-4">⚡</div>
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Fast & Reliable</h3>
                    <p className="text-gray-600">
                      Our infrastructure is built for speed and reliability. Get results in minutes, not hours.
                    </p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="text-2xl mr-4">🔒</div>
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Secure & Private</h3>
                    <p className="text-gray-600">
                      Your data is encrypted and secure. We never share your content with third parties.
                    </p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="text-2xl mr-4">📊</div>
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Detailed Analytics</h3>
                    <p className="text-gray-600">
                      Track your usage, monitor costs, and optimize your workflows with comprehensive analytics.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Our Technology</h2>
              <p className="text-gray-700 mb-4">
                PipelineHub is built on cutting-edge AI technology and modern cloud infrastructure:
              </p>
              <ul className="list-disc pl-6 text-gray-700 mb-4">
                <li>State-of-the-art language models for content generation</li>
                <li>Advanced voice synthesis and cloning technology</li>
                <li>Scalable cloud infrastructure for reliable performance</li>
                <li>Real-time processing and job queue management</li>
                <li>Secure payment processing through Stripe</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Our Values</h2>
              <div className="bg-gray-50 p-6 rounded-lg">
                <ul className="space-y-3">
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3">→</span>
                    <span className="text-gray-700"><strong>Innovation:</strong> We constantly push the boundaries of what's possible with AI.</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3">→</span>
                    <span className="text-gray-700"><strong>Transparency:</strong> Clear pricing, honest communication, no hidden agendas.</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3">→</span>
                    <span className="text-gray-700"><strong>Quality:</strong> We deliver high-quality results that meet professional standards.</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3">→</span>
                    <span className="text-gray-700"><strong>Support:</strong> We're here to help you succeed with responsive customer support.</span>
                  </li>
                </ul>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Get Started Today</h2>
              <p className="text-gray-700 mb-4">
                Join thousands of creators, marketers, and businesses who trust PipelineHub for their content automation needs.
              </p>
              <div className="flex gap-4">
                <a
                  href="/auth/register"
                  className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
                >
                  Start Free Trial
                </a>
                <a
                  href="/contact"
                  className="bg-gray-200 text-gray-700 px-6 py-3 rounded-lg font-semibold hover:bg-gray-300 transition"
                >
                  Contact Sales
                </a>
              </div>
            </section>
          </div>

          <div className="mt-8 pt-8 border-t border-gray-200">
            <a href="/" className="text-blue-600 hover:underline">
              ← Back to Home
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
