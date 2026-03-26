'use client';

import { useState, useRef, useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';

type MotionType = 'Zoom In' | 'Zoom Out' | 'Pan Left → Right' | 'Pan Right → Left' | 'Random';
type AspectRatio = '16:9' | '9:16';
type Intensity = 'Low' | 'Medium' | 'High';
type Speed = 'Slow' | 'Medium' | 'Fast';

interface JobStatus {
  id: string;
  total: number;
  completed: number;
  files: { id: number; originalName: string; status: string; outputFile: string | null }[];
  status: 'pending' | 'processing' | 'merging' | 'done' | 'error';
  finalVideo: string | null;
  progress: number;
}

export default function ImageToVideoPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [motionType, setMotionType] = useState<MotionType>('Zoom In');
  const [intensity, setIntensity] = useState<Intensity>('Medium');
  const [speed, setSpeed] = useState<Speed>('Medium');
  const [duration, setDuration] = useState<number>(4);
  const [saveClips, setSaveClips] = useState<boolean>(true);
  const [mergeVideo, setMergeVideo] = useState<boolean>(false);

  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => previews.forEach(p => URL.revokeObjectURL(p));
  }, [previews]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles(prev => [...prev, ...newFiles]);
      setPreviews(prev => [...prev, ...newFiles.map(f => URL.createObjectURL(f))]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
    setPreviews(prev => {
      URL.revokeObjectURL(prev[index]);
      return prev.filter((_, i) => i !== index);
    });
  };

  const startJob = async () => {
    if (files.length === 0) {
      setError('Please upload at least one image');
      return;
    }

    setError('');
    setJobId(null);
    setJobStatus(null);

    const formData = new FormData();
    files.forEach(file => formData.append('images', file));
    formData.append('aspectRatio', aspectRatio);
    formData.append('motionType', motionType);
    formData.append('intensity', intensity);
    formData.append('speed', speed);
    formData.append('duration', duration.toString());
    formData.append('saveClips', saveClips.toString());
    formData.append('mergeVideo', mergeVideo.toString());

    try {
      const res = await fetch('/api/image-to-video', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start job');
      
      setJobId(data.jobId);
    } catch (err: any) {
      setError(err.message || 'Failed to start job');
    }
  };

  useEffect(() => {
    if (!jobId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/image-to-video/status/${jobId}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();
        if (res.ok) {
          setJobStatus(data);
          if (data.status === 'done' || data.status === 'error') {
            clearInterval(interval);
          }
        }
      } catch (err) {
        console.error('Failed to fetch status', err);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [jobId]);

  const renderStatusBadge = (status: string) => {
    switch(status) {
      case 'pending': return <span className="bg-gray-100 text-gray-800 text-xs px-2 py-1 rounded">Pending</span>;
      case 'processing': return <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">Processing</span>;
      case 'done': return <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded">Done</span>;
      case 'error': return <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded">Error</span>;
      default: return null;
    }
  };

  return (
    <DashboardLayout>
      <div className="p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Image to Video</h1>
          <p className="text-gray-600">Convert bulk images to engaging video clips with Ken Burns effects</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Config Column */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Upload Section / Processing List */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">Images & Progress</h2>
                {!jobStatus && (
                  <button onClick={() => fileInputRef.current?.click()} className="text-sm bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-200 transition-colors font-medium">
                    + Add Images
                  </button>
                )}
              </div>

              <input type="file" multiple accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} disabled={!!jobStatus} />

              {files.length === 0 && !jobStatus ? (
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:bg-gray-50 transition-colors" onClick={() => fileInputRef.current?.click()}>
                  <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-sm text-gray-600">Click to upload or drag and drop</p>
                  <p className="text-xs text-gray-500 mt-1">PNG, JPG up to 10MB</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                  {files.map((file, idx) => {
                    const jFile = jobStatus?.files?.[idx];
                    const status = jFile?.status || 'ready';
                    return (
                      <div key={idx} className="flex items-center gap-4 p-3 border border-gray-200 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
                        <img src={previews[idx]} className="w-16 h-16 object-cover rounded shadow-sm border border-gray-200" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                          <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                        <div className="flex items-center gap-3">
                          {status === 'ready' && <span className="bg-gray-200 text-gray-700 text-xs px-2.5 py-1 rounded-full font-medium">Ready</span>}
                          {status === 'pending' && <span className="bg-yellow-100 text-yellow-800 text-xs px-2.5 py-1 rounded-full font-medium">Pending</span>}
                          {status === 'processing' && <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-medium animate-pulse flex items-center gap-1"><svg className="animate-spin h-3 w-3" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>Processing</span>}
                          {status === 'done' && <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"></path></svg>Done</span>}
                          {status === 'error' && <span className="bg-red-100 text-red-800 text-xs px-2.5 py-1 rounded-full font-medium">Error</span>}

                          {status === 'done' && jFile?.outputFile && (
                            <a href={`/api/image-to-video/download/${jobStatus?.id}/${jFile.outputFile}`} target="_blank" className="text-blue-600 hover:text-blue-800 p-1.5 bg-blue-50 rounded hover:bg-blue-100 transition-colors" title="Download Clip">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                            </a>
                          )}
                          {!jobStatus && (
                            <button onClick={(e) => { e.stopPropagation(); removeFile(idx); }} className="text-red-500 hover:bg-red-50 p-1.5 rounded transition-colors" title="Remove image">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Settings Section */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold mb-6">Configuration</h2>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Aspect Ratio</label>
                  <select 
                    value={aspectRatio} 
                    onChange={e => setAspectRatio(e.target.value as AspectRatio)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="16:9">16:9 (YouTube, Landscape)</option>
                    <option value="9:16">9:16 (Shorts, Reels, TikTok)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Motion Type</label>
                  <select 
                    value={motionType} 
                    onChange={e => setMotionType(e.target.value as MotionType)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Zoom In">Zoom In</option>
                    <option value="Zoom Out">Zoom Out</option>
                    <option value="Pan Left → Right">Pan Left → Right</option>
                    <option value="Pan Right → Left">Pan Right → Left</option>
                    <option value="Random">Random Mix</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Intensity</label>
                  <div className="flex gap-4">
                    {['Low', 'Medium', 'High'].map(opt => (
                      <label key={opt} className="flex items-center gap-2">
                        <input type="radio" name="intensity" value={opt} checked={intensity === opt} onChange={() => setIntensity(opt as Intensity)} className="text-blue-600" />
                        <span className="text-sm">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Speed</label>
                  <div className="flex gap-4">
                    {['Slow', 'Medium', 'Fast'].map(opt => (
                      <label key={opt} className="flex items-center gap-2">
                        <input type="radio" name="speed" value={opt} checked={speed === opt} onChange={() => setSpeed(opt as Speed)} className="text-blue-600" />
                        <span className="text-sm">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Duration per image (seconds)</label>
                  <input 
                    type="number" 
                    min="1" max="30" 
                    value={duration} 
                    onChange={e => setDuration(parseInt(e.target.value))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Output Options</label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <div className="relative">
                        <input type="checkbox" className="sr-only" checked={saveClips} onChange={e => setSaveClips(e.target.checked)} />
                        <div className={`block w-10 h-6 rounded-full transition-colors ${saveClips ? 'bg-blue-500' : 'bg-gray-300'}`}></div>
                        <div className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${saveClips ? 'transform translate-x-4' : ''}`}></div>
                      </div>
                      <span className="text-sm text-gray-700">Save individual clips</span>
                    </label>
                    <label className="flex items-center gap-3 cursor-pointer">
                      <div className="relative">
                        <input type="checkbox" className="sr-only" checked={mergeVideo} onChange={e => setMergeVideo(e.target.checked)} />
                        <div className={`block w-10 h-6 rounded-full transition-colors ${mergeVideo ? 'bg-blue-500' : 'bg-gray-300'}`}></div>
                        <div className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${mergeVideo ? 'transform translate-x-4' : ''}`}></div>
                      </div>
                      <span className="text-sm text-gray-700">Merge into final video</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="mt-8 border-t border-gray-200 pt-6">
                <button
                  onClick={startJob}
                  disabled={jobStatus?.status === 'processing' || jobStatus?.status === 'merging'}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
                >
                  {jobStatus?.status === 'processing' || jobStatus?.status === 'merging' 
                    ? 'Processing...' 
                    : 'Generate Videos'}
                </button>
              </div>
            </div>
          </div>

          {/* Progress Tracking Column */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm p-6 sticky top-8">
              <h2 className="text-xl font-semibold mb-6">Status</h2>
              
              {!jobStatus ? (
                <div className="text-center text-gray-500 py-8">
                  Ready to process {files.length} images.
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Global Progress */}
                  <div>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="font-medium text-gray-700">Overall Progress</span>
                      <span className="text-blue-600 font-medium">{jobStatus.progress}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                      <div className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" style={{ width: `${jobStatus.progress}%` }}></div>
                    </div>
                    <p className="text-xs text-gray-500 mt-2 text-center">
                      Processed {jobStatus.completed} of {jobStatus.total} images
                      {jobStatus.status === 'merging' && ' • Merging Final Video...'}
                    </p>
                  </div>

                  {/* Final Output Link */}
                  {jobStatus.status === 'done' && jobStatus.finalVideo && (
                    <div className="bg-green-50 border border-green-200 p-4 rounded-lg text-center">
                      <h3 className="text-green-800 font-medium mb-2">Final Merged Video Ready!</h3>
                      <a 
                        href={`/api/image-to-video/download/${jobStatus?.id}/${jobStatus.finalVideo}`}
                        target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded font-medium hover:bg-green-700 transition-colors"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                        Download Full Video
                      </a>
                    </div>
                  )}

                  {/* Completion Message */}
                  {jobStatus.status === 'done' && !jobStatus.finalVideo && (
                    <div className="text-center text-green-600 font-medium">
                      All clips processed successfully!
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}