'use client';

import { useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';

type PipelineStep = 'input' | 'writing' | 'reviewing' | 'decision' | 'generating-prompts' | 'complete';

interface PipelineState {
  step: PipelineStep;
  topic: string;
  youtubeLink: string;
  customMessage: string;
  script: string;
  review: {
    rating: number;
    feedback: string;
    suggestions: string[];
  } | null;
  scenePrompts: string[];
  title: string;
  thumbnailPrompt: string;
  iterationCount: number;
}

export default function ScriptGeneratorPage() {
  const API = 'http://localhost:3000/api';
  const [state, setState] = useState<PipelineState>({
    step: 'input',
    topic: '',
    youtubeLink: '',
    customMessage: '',
    script: '',
    review: null,
    scenePrompts: [],
    title: '',
    thumbnailPrompt: '',
    iterationCount: 0,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleStartPipeline = async () => {
    if (!state.topic.trim() && !state.youtubeLink.trim()) {
      setError('Please provide either a topic or YouTube link');
      return;
    }

    setError('');
    setLoading(true);
    setState(prev => ({ ...prev, step: 'writing' }));

    try {
      // Call API to generate script
      const response = await fetch(`${API}/script-pipeline/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          topic: state.topic,
          youtubeLink: state.youtubeLink,
          customMessage: state.customMessage,
        }),
      });

      const text = await response.text();
      let data: any;
      try { data = JSON.parse(text); } catch { throw new Error(text.slice(0, 200) || 'Server error'); }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate script');
      }

      setState(prev => ({
        ...prev,
        script: data.script,
        step: 'reviewing',
      }));

      // Auto-start review
      await handleReview(data.script);
    } catch (err: any) {
      setError(err.message);
      setState(prev => ({ ...prev, step: 'input' }));
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (scriptToReview: string) => {
    setLoading(true);
    setState(prev => ({ ...prev, step: 'reviewing' }));

    try {
      const reviewResponse = await fetch(`${API}/script-pipeline/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          script: scriptToReview,
          topic: state.topic,
        }),
      });

      const reviewText = await reviewResponse.text();
      let reviewData: any;
      try { reviewData = JSON.parse(reviewText); } catch { throw new Error(reviewText.slice(0, 200) || 'Server error'); }

      if (!reviewResponse.ok) {
        throw new Error(reviewData.error || 'Failed to review script');
      }

      setState(prev => ({
        ...prev,
        review: reviewData.review,
        step: 'decision',
        iterationCount: prev.iterationCount + 1,
      }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    if (state.iterationCount >= 5) {
      setError('Maximum iterations (5) reached. Please start a new pipeline.');
      return;
    }

    setError('');
    setLoading(true);
    setState(prev => ({ ...prev, step: 'writing' }));

    try {
      const response = await fetch(`${API}/script-pipeline/regenerate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          topic: state.topic,
          youtubeLink: state.youtubeLink,
          customMessage: state.customMessage,
          previousScript: state.script,
          reviewFeedback: state.review?.feedback,
        }),
      });

      const regenText = await response.text();
      let data: any;
      try { data = JSON.parse(regenText); } catch { throw new Error(regenText.slice(0, 200) || 'Server error'); }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to regenerate script');
      }

      setState(prev => ({
        ...prev,
        script: data.script,
        step: 'reviewing',
      }));

      await handleReview(data.script);
    } catch (err: any) {
      setError(err.message);
      setState(prev => ({ ...prev, step: 'decision' }));
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    setError('');
    setLoading(true);
    setState(prev => ({ ...prev, step: 'generating-prompts' }));

    try {
      const response = await fetch(`${API}/script-pipeline/finalize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          script: state.script,
          topic: state.topic,
        }),
      });

      const finalText = await response.text();
      let finalData: any;
      try { finalData = JSON.parse(finalText); } catch { throw new Error(finalText.slice(0, 200) || 'Server error'); }

      if (!response.ok) {
        throw new Error(finalData.error || 'Failed to generate prompts');
      }

      setState(prev => ({
        ...prev,
        scenePrompts: finalData.scenePrompts,
        title: finalData.title,
        thumbnailPrompt: finalData.thumbnailPrompt,
        step: 'complete',
      }));
    } catch (err: any) {
      setError(err.message);
      setState(prev => ({ ...prev, step: 'decision' }));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setState({
      step: 'input',
      topic: '',
      youtubeLink: '',
      customMessage: '',
      script: '',
      review: null,
      scenePrompts: [],
      title: '',
      thumbnailPrompt: '',
      iterationCount: 0,
    });
    setError('');
  };

  return (
    <DashboardLayout>
      <div className="p-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Script Generator Pipeline</h1>
          <p className="text-gray-600">AI-powered YouTube script generation with automated review</p>
        </div>

        {/* Pipeline Stepper */}
        <div className="mb-8 bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            {[
              { id: 'input', label: 'Input', icon: '📝' },
              { id: 'writing', label: 'Writing', icon: '✍️' },
              { id: 'reviewing', label: 'Review', icon: '🔍' },
              { id: 'decision', label: 'Decision', icon: '🤔' },
              { id: 'generating-prompts', label: 'Prompts', icon: '🎨' },
              { id: 'complete', label: 'Complete', icon: '✅' },
            ].map((step, index, arr) => (
              <div key={step.id} className="flex items-center flex-1">
                <div className="flex flex-col items-center flex-1">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-xl mb-2 transition-colors ${
                      state.step === step.id
                        ? 'bg-blue-500 text-white'
                        : ['writing', 'reviewing', 'decision', 'generating-prompts', 'complete'].indexOf(state.step) >
                          ['writing', 'reviewing', 'decision', 'generating-prompts', 'complete'].indexOf(step.id)
                        ? 'bg-green-500 text-white'
                        : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {step.icon}
                  </div>
                  <span className="text-sm font-medium text-gray-700">{step.label}</span>
                </div>
                {index < arr.length - 1 && (
                  <div className="flex-1 h-1 bg-gray-200 mx-2">
                    <div
                      className={`h-full transition-all ${
                        ['writing', 'reviewing', 'decision', 'generating-prompts', 'complete'].indexOf(state.step) >
                        index
                          ? 'bg-green-500'
                          : 'bg-gray-200'
                      }`}
                      style={{ width: '100%' }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        {/* Input Step */}
        {state.step === 'input' && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h2 className="text-xl font-semibold mb-4">Start New Pipeline</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Topic *
                </label>
                <input
                  type="text"
                  value={state.topic}
                  onChange={(e) => setState(prev => ({ ...prev, topic: e.target.value }))}
                  placeholder="e.g., AI in Healthcare, Future of Web Development"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  YouTube Link (Optional)
                </label>
                <input
                  type="text"
                  value={state.youtubeLink}
                  onChange={(e) => setState(prev => ({ ...prev, youtubeLink: e.target.value }))}
                  placeholder="https://youtube.com/watch?v=..."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Custom Instructions (Optional)
                </label>
                <textarea
                  value={state.customMessage}
                  onChange={(e) => setState(prev => ({ ...prev, customMessage: e.target.value }))}
                  placeholder="Any specific requirements or style preferences..."
                  rows={4}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <button
                onClick={handleStartPipeline}
                disabled={loading}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Starting Pipeline...' : 'Start Pipeline'}
              </button>
            </div>
          </div>
        )}

        {/* Writing/Reviewing Step */}
        {(state.step === 'writing' || state.step === 'reviewing') && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">
                  {state.step === 'writing' ? 'Generating Script...' : 'Reviewing Script...'}
                </h3>
                <p className="text-gray-600">
                  {state.step === 'writing' 
                    ? 'AI is crafting your YouTube script' 
                    : 'AI reviewer is analyzing the script'}
                </p>
                {state.iterationCount > 0 && (
                  <p className="text-sm text-gray-500 mt-2">Iteration {state.iterationCount}/5</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Decision Step */}
        {state.step === 'decision' && state.review && (
          <div className="space-y-6">
            {/* Script Display */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">Generated Script</h2>
              <div className="bg-gray-50 rounded-lg p-4 max-h-96 overflow-y-auto">
                <pre className="whitespace-pre-wrap text-sm text-gray-800 font-mono">
                  {state.script}
                </pre>
              </div>
            </div>

            {/* Review Display */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">AI Review</h2>
              
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-medium text-gray-700">Rating:</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <span key={star} className={star <= state.review!.rating ? 'text-yellow-400' : 'text-gray-300'}>
                        ⭐
                      </span>
                    ))}
                  </div>
                  <span className="text-sm text-gray-600">({state.review.rating}/5)</span>
                </div>
              </div>

              <div className="mb-4">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Feedback:</h3>
                <p className="text-gray-800">{state.review.feedback}</p>
              </div>

              {state.review.suggestions.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2">Suggestions:</h3>
                  <ul className="list-disc list-inside space-y-1">
                    {state.review.suggestions.map((suggestion, index) => (
                      <li key={index} className="text-gray-800">{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex gap-4">
                <button
                  onClick={handleAccept}
                  disabled={loading}
                  className="flex-1 bg-green-600 text-white py-3 rounded-lg font-medium hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  ✅ Accept & Generate Prompts
                </button>
                <button
                  onClick={handleRegenerate}
                  disabled={loading || state.iterationCount >= 5}
                  className="flex-1 bg-orange-600 text-white py-3 rounded-lg font-medium hover:bg-orange-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  🔄 Regenerate Script ({state.iterationCount}/5)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Generating Prompts Step */}
        {state.step === 'generating-prompts' && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">
                  Generating Prompts...
                </h3>
                <p className="text-gray-600">
                  Creating scene prompts, title, and thumbnail
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Complete Step */}
        {state.step === 'complete' && (
          <div className="space-y-6">
            {/* Final Script */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">✅ Final Script</h2>
              <div className="bg-gray-50 rounded-lg p-4 max-h-96 overflow-y-auto">
                <pre className="whitespace-pre-wrap text-sm text-gray-800 font-mono">
                  {state.script}
                </pre>
              </div>
            </div>

            {/* Title */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">📝 Title</h2>
              <p className="text-lg text-gray-800">{state.title}</p>
            </div>

            {/* Scene Prompts */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">🎬 Scene Prompts</h2>
              <div className="space-y-3">
                {state.scenePrompts.map((prompt, index) => (
                  <div key={index} className="bg-gray-50 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <span className="bg-blue-100 text-blue-800 text-sm font-medium px-2.5 py-0.5 rounded">
                        Scene {index + 1}
                      </span>
                      <p className="text-gray-800 flex-1">{prompt}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Thumbnail Prompt */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-4">🖼️ Thumbnail Prompt</h2>
              <p className="text-gray-800">{state.thumbnailPrompt}</p>
            </div>

            {/* Actions */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <button
                onClick={handleReset}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 transition-colors"
              >
                🚀 Start New Pipeline
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
