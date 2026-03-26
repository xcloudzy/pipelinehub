-- Seed data for PipelineHub

-- Insert default plans
INSERT INTO plans (name, price_monthly, tokens_per_month, description) VALUES
('Starter', 20.00, 500000000, '500M tokens per month - Perfect for getting started'),
('Pro', 50.00, 1500000000, '1.5B tokens per month - For power users'),
('Enterprise', 200.00, 10000000000, '10B tokens per month - Unlimited pipelines');

-- Insert pipeline types
INSERT INTO pipeline_types (name, display_name, description, config_schema) VALUES
(
    'youtube_script',
    'YouTube Script Generator',
    'Research topics, generate scripts, and create image prompts for YouTube videos',
    '{
        "type": "object",
        "properties": {
            "research_days": {"type": "integer", "default": 3},
            "topics_count": {"type": "integer", "default": 10},
            "script_length": {"type": "string", "enum": ["short", "medium", "long"]},
            "language": {"type": "string", "default": "hindi"}
        }
    }'::jsonb
),
(
    'voice_clone',
    'Voice Cloning',
    'Clone voice from audio samples and generate speech',
    '{
        "type": "object",
        "properties": {
            "voice_sample_url": {"type": "string"},
            "language": {"type": "string", "default": "hindi"},
            "quality": {"type": "string", "enum": ["standard", "high"]}
        }
    }'::jsonb
),
(
    'video_generator',
    'Video Generator',
    'Generate complete videos from scripts with voiceover and visuals',
    '{
        "type": "object",
        "properties": {
            "resolution": {"type": "string", "enum": ["720p", "1080p", "4k"]},
            "style": {"type": "string", "enum": ["minimal", "dynamic", "cinematic"]},
            "music": {"type": "boolean", "default": false}
        }
    }'::jsonb
);
