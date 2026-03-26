const nodemailer = require('nodemailer');
require('dotenv').config();

// Create transporter
let transporter;

if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
} else {
  // Development: Use ethereal email (fake SMTP)
  console.log('⚠️  No SMTP configured, using test account');
  nodemailer.createTestAccount().then(account => {
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: account.user,
        pass: account.pass,
      },
    });
    console.log('✓ Test email account created:', account.user);
  });
}

/**
 * Send email
 */
async function sendEmail({ to, subject, html, text }) {
  try {
    const info = await transporter.sendMail({
      from: process.env.FROM_EMAIL || '"PipelineHub" <noreply@pipelinehub.com>',
      to,
      subject,
      text,
      html,
    });

    console.log('✓ Email sent:', info.messageId);
    
    // Preview URL for ethereal
    if (process.env.NODE_ENV === 'development') {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }

    return info;
  } catch (error) {
    console.error('✗ Email send failed:', error);
    throw error;
  }
}

/**
 * Send welcome email
 */
async function sendWelcomeEmail(user) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #2563eb;">Welcome to PipelineHub!</h1>
      <p>Hi ${user.name},</p>
      <p>Thank you for registering with PipelineHub. We're excited to have you on board!</p>
      <p>With PipelineHub, you can:</p>
      <ul>
        <li>Generate YouTube scripts automatically</li>
        <li>Clone voices for audio content</li>
        <li>Create videos with AI</li>
        <li>Track your token usage in real-time</li>
      </ul>
      <p>Get started by subscribing to a plan and creating your first pipeline.</p>
      <a href="${process.env.FRONTEND_URL}/dashboard" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Go to Dashboard</a>
      <p>If you have any questions, feel free to reach out to our support team.</p>
      <p>Best regards,<br>The PipelineHub Team</p>
    </div>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Welcome to PipelineHub!',
    html,
    text: `Welcome to PipelineHub! Thank you for registering.`,
  });
}

/**
 * Send subscription confirmation email
 */
async function sendSubscriptionEmail(user, subscription, plan) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #2563eb;">Subscription Confirmed!</h1>
      <p>Hi ${user.name},</p>
      <p>Your subscription to the <strong>${plan.name}</strong> plan has been confirmed.</p>
      <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0;">Subscription Details</h3>
        <p><strong>Plan:</strong> ${plan.name}</p>
        <p><strong>Price:</strong> $${plan.price_monthly}/month</p>
        <p><strong>Token Limit:</strong> ${(plan.tokens_per_month / 1000000).toFixed(0)}M tokens/month</p>
        <p><strong>Billing Cycle:</strong> ${new Date(subscription.billing_cycle_start).toLocaleDateString()} - ${new Date(subscription.billing_cycle_end).toLocaleDateString()}</p>
      </div>
      <p>You can now start using all pipeline features!</p>
      <a href="${process.env.FRONTEND_URL}/dashboard" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Go to Dashboard</a>
      <p>Best regards,<br>The PipelineHub Team</p>
    </div>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Subscription Confirmed - PipelineHub',
    html,
    text: `Your subscription to ${plan.name} has been confirmed.`,
  });
}

/**
 * Send password reset email
 */
async function sendPasswordResetEmail(user, resetToken) {
  const resetUrl = `${process.env.FRONTEND_URL}/auth/reset-password?token=${resetToken}`;
  
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #2563eb;">Reset Your Password</h1>
      <p>Hi ${user.name},</p>
      <p>We received a request to reset your password. Click the button below to create a new password:</p>
      <a href="${resetUrl}" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Reset Password</a>
      <p>This link will expire in 1 hour.</p>
      <p>If you didn't request a password reset, you can safely ignore this email.</p>
      <p>Best regards,<br>The PipelineHub Team</p>
    </div>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Reset Your Password - PipelineHub',
    html,
    text: `Reset your password: ${resetUrl}`,
  });
}

/**
 * Send pipeline completion notification
 */
async function sendPipelineCompletionEmail(user, pipeline, run) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #2563eb;">Pipeline Completed!</h1>
      <p>Hi ${user.name},</p>
      <p>Your pipeline <strong>${pipeline.name}</strong> has completed successfully.</p>
      <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0;">Run Details</h3>
        <p><strong>Pipeline:</strong> ${pipeline.name}</p>
        <p><strong>Status:</strong> ${run.status}</p>
        <p><strong>Tokens Used:</strong> ${run.tokens_consumed?.toLocaleString() || 0}</p>
        <p><strong>Completed:</strong> ${new Date(run.completed_at).toLocaleString()}</p>
      </div>
      <a href="${process.env.FRONTEND_URL}/dashboard/pipelines/${pipeline.id}" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0;">View Results</a>
      <p>Best regards,<br>The PipelineHub Team</p>
    </div>
  `;

  return sendEmail({
    to: user.email,
    subject: `Pipeline Completed: ${pipeline.name}`,
    html,
    text: `Your pipeline ${pipeline.name} has completed.`,
  });
}

/**
 * Send low token warning
 */
async function sendLowTokenWarning(user, subscription) {
  const percentUsed = (subscription.tokens_used / subscription.tokens_limit * 100).toFixed(0);
  
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #f59e0b;">Token Usage Warning</h1>
      <p>Hi ${user.name},</p>
      <p>You've used <strong>${percentUsed}%</strong> of your monthly token quota.</p>
      <div style="background: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
        <p><strong>Tokens Used:</strong> ${subscription.tokens_used.toLocaleString()}</p>
        <p><strong>Tokens Remaining:</strong> ${(subscription.tokens_limit - subscription.tokens_used).toLocaleString()}</p>
        <p><strong>Resets:</strong> ${new Date(subscription.billing_cycle_end).toLocaleDateString()}</p>
      </div>
      <p>Consider upgrading your plan if you need more tokens.</p>
      <a href="${process.env.FRONTEND_URL}/dashboard/subscribe" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Upgrade Plan</a>
      <p>Best regards,<br>The PipelineHub Team</p>
    </div>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Token Usage Warning - PipelineHub',
    html,
    text: `You've used ${percentUsed}% of your monthly tokens.`,
  });
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendSubscriptionEmail,
  sendPasswordResetEmail,
  sendPipelineCompletionEmail,
  sendLowTokenWarning,
};
