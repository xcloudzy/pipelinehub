export default function FAQPage() {
  const faqs = [
    {
      category: "General",
      questions: [
        {
          q: "What is PipelineHub?",
          a: "PipelineHub is an AI-powered automation platform that provides various pipelines for content creation, including YouTube script generation, voice cloning, and video creation. We use a token-based pricing model for transparent and fair billing."
        },
        {
          q: "How does token-based pricing work?",
          a: "Each subscription plan includes a monthly allocation of tokens. Tokens are consumed when you run pipelines, with different operations consuming different amounts. You can track your usage in real-time through your dashboard."
        },
        {
          q: "What happens if I run out of tokens?",
          a: "If you exhaust your monthly token allocation, you can either wait until your next billing cycle (when tokens reset) or upgrade to a higher plan with more tokens."
        }
      ]
    },
    {
      category: "Billing & Subscriptions",
      questions: [
        {
          q: "What payment methods do you accept?",
          a: "We accept all major credit cards (Visa, Mastercard, American Express) through our secure payment processor, Stripe."
        },
        {
          q: "Can I cancel my subscription anytime?",
          a: "Yes, you can cancel your subscription at any time. Cancellation takes effect at the end of your current billing period, and you'll retain access until then."
        },
        {
          q: "Do unused tokens roll over?",
          a: "No, unused tokens do not roll over to the next billing cycle. Each month starts with a fresh token allocation based on your plan."
        },
        {
          q: "Is there a free trial?",
          a: "We offer a Starter plan at $20/month with 500M tokens. This is the most affordable way to try our service."
        },
        {
          q: "Can I upgrade or downgrade my plan?",
          a: "Yes, you can change your plan at any time. Upgrades take effect immediately, while downgrades take effect at the next billing cycle."
        }
      ]
    },
    {
      category: "Pipelines",
      questions: [
        {
          q: "What pipelines are available?",
          a: "Currently, we offer three main pipelines: YouTube Script Generator (research, writing, image prompts), Voice Cloning (clone voices from samples), and Video Generator (create complete videos with voiceover and visuals)."
        },
        {
          q: "How long does pipeline execution take?",
          a: "Execution time varies by pipeline type and complexity. YouTube scripts typically take 2-3 minutes, voice cloning 1-2 minutes, and video generation 5-10 minutes."
        },
        {
          q: "Can I run multiple pipelines simultaneously?",
          a: "Yes, you can run multiple pipelines at the same time. They are processed asynchronously in our job queue."
        },
        {
          q: "What languages are supported?",
          a: "Currently, we support Hindi and English for most pipelines. We're working on adding more languages."
        }
      ]
    },
    {
      category: "Technical",
      questions: [
        {
          q: "Is there an API available?",
          a: "Yes, we provide a RESTful API for programmatic access. API documentation is available in your dashboard."
        },
        {
          q: "How is my data stored?",
          a: "Your data is stored securely in encrypted databases. We use industry-standard security practices and never share your data with third parties."
        },
        {
          q: "What happens to my content when I delete my account?",
          a: "When you delete your account, all your personal data and content are permanently deleted within 30 days, except where required by law."
        },
        {
          q: "Do you have uptime guarantees?",
          a: "We strive for 99.9% uptime. While we don't offer SLA guarantees on standard plans, Enterprise customers can discuss custom SLAs."
        }
      ]
    },
    {
      category: "Support",
      questions: [
        {
          q: "How can I get help?",
          a: "You can reach our support team via email at support@pipelinehub.com. We typically respond within 24 hours during business days."
        },
        {
          q: "Do you offer refunds?",
          a: "We offer refunds on a case-by-case basis within 7 days of purchase if you haven't used more than 10% of your token allocation."
        },
        {
          q: "Is there documentation available?",
          a: "Yes, comprehensive documentation is available in your dashboard, including API docs, tutorials, and best practices."
        }
      ]
    }
  ]

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Frequently Asked Questions</h1>
          <p className="text-gray-600 mb-8">
            Find answers to common questions about PipelineHub. Can't find what you're looking for? <a href="/contact" className="text-blue-600 hover:underline">Contact us</a>.
          </p>

          <div className="space-y-8">
            {faqs.map((category, idx) => (
              <div key={idx}>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">{category.category}</h2>
                <div className="space-y-6">
                  {category.questions.map((faq, qIdx) => (
                    <div key={qIdx} className="border-b border-gray-200 pb-6 last:border-0">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {faq.q}
                      </h3>
                      <p className="text-gray-700">
                        {faq.a}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 bg-blue-50 p-6 rounded-lg">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Still have questions?</h3>
            <p className="text-gray-700 mb-4">
              Our support team is here to help. Reach out and we'll get back to you as soon as possible.
            </p>
            <a
              href="/contact"
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
            >
              Contact Support
            </a>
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
