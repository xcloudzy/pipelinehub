'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { subscriptions } from '@/lib/api'
import DashboardLayout from '@/components/DashboardLayout'

export default function SubscribePage() {
  const router = useRouter()
  const [plans, setPlans] = useState<any[]>([])
  const [currentSub, setCurrentSub] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [subscribing, setSubscribing] = useState<number | null>(null)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const [plansRes, subRes] = await Promise.all([
        subscriptions.getPlans(),
        subscriptions.getCurrent(),
      ])
      setPlans(plansRes.data.plans)
      setCurrentSub(subRes.data.subscription)
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubscribe = async (planId: number) => {
    setSubscribing(planId)
    try {
      await subscriptions.subscribe(planId)
      alert('Subscription successful!')
      router.push('/dashboard')
    } catch (error: any) {
      alert(error.response?.data?.error || 'Subscription failed')
    } finally {
      setSubscribing(null)
    }
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <div className="text-xl text-gray-600">Loading...</div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Choose Your Plan</h1>
          <p className="text-gray-600">
            {currentSub
              ? `Current plan: ${currentSub.plan_name}`
              : 'Select a plan to get started'}
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white rounded-xl shadow-lg p-8 ${
                currentSub?.plan_id === plan.id ? 'border-4 border-blue-600' : 'border-2 border-gray-200'
              }`}
            >
              {currentSub?.plan_id === plan.id && (
                <div className="bg-blue-600 text-white px-4 py-1 rounded-full text-sm font-semibold mb-4 inline-block">
                  Current Plan
                </div>
              )}
              <h3 className="text-2xl font-bold mb-2">{plan.name}</h3>
              <div className="text-4xl font-bold text-blue-600 mb-4">
                ${plan.price_monthly}
                <span className="text-lg text-gray-600">/mo</span>
              </div>
              <p className="text-gray-600 mb-6">
                {(plan.tokens_per_month / 1000000).toFixed(0)}M tokens per month
              </p>
              <p className="text-sm text-gray-500 mb-6">{plan.description}</p>
              <button
                onClick={() => handleSubscribe(plan.id)}
                disabled={subscribing === plan.id || currentSub?.plan_id === plan.id}
                className="w-full bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {subscribing === plan.id
                  ? 'Processing...'
                  : currentSub?.plan_id === plan.id
                  ? 'Current Plan'
                  : 'Subscribe'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  )
}
