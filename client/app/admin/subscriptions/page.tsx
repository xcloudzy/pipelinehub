'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AdminLayout from '@/components/AdminLayout';

export default function AdminSubscriptionsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/users');
  }, []);

  return (
    <AdminLayout>
      <div className="p-8 text-gray-500 text-sm">
        Subscriptions are managed per-user. Redirecting to Users...
      </div>
    </AdminLayout>
  );
}
