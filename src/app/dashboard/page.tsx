'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clearAuth, getAuthUser, getToken, type AuthUser } from '@/lib/auth';

const menuItems = [
  'Dashboard',
  'Locations',
  'Landlords',
  'Properties',
  'Available Houses',
  'Rental Requests',
  'Occupancy',
  'Payments & Tax',
  'Reports',
  'Audit Logs',
  'Users & Roles',
];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
  const token = getToken();
  const authUser = getAuthUser();

  if (!token || !authUser) {
  router.push('/');
  return;
  }

  setUser(authUser);
  }, [router]);

  function logout() {
  clearAuth();
  router.push('/');
  }

  if (!user) {
  return (
  <main className="flex min-h-screen items-center justify-center">
  Loading...
  </main>
  );
  }

  return (
  <main className="min-h-screen bg-[#eef3f9]">
  <header className="flex items-center justify-between bg-[#14245c] px-8 py-6 text-white">
  <div>
  <h1 className="text-3xl font-black">
  Tenant, Property & Occupancy Dashboard
  </h1>
  <p className="mt-1 text-sm text-blue-100">
  Welcome, {user.fullName}
  </p>
  </div>

  <div className="flex items-center gap-4">
  <div className="rounded-xl border border-white/20 bg-white/10 px-5 py-3">
  <div className="text-xs text-blue-100">ROLE</div>
  <div className="font-black">{user.role}</div>
  </div>

  <button
  onClick={logout}
  className="rounded-xl bg-[#ffc400] px-6 py-3 font-black text-[#14245c]" > Logout
  </button>
  </div>
  </header>

  <div className="grid min-h-[calc(100vh-96px)] grid-cols-[300px_1fr]">
  <aside className="border-r border-slate-200 bg-white p-6">
  <h2 className="text-2xl font-black text-[#14245c]">Navigation</h2>

  <nav className="mt-8 space-y-2">
  {menuItems.map((item) => (
  <button
  key={item}
  onClick={() => {
  if (item === 'Locations') router.push('/locations');
  }}
  className="w-full rounded-xl px-4 py-3 text-left font-bold text-[#0f1f3d] hover:bg-slate-100" > {item}
  </button>
  ))}
  </nav>
  </aside>

  <section className="p-8">
  <h2 className="text-4xl font-black text-[#14245c]">
  System Overview
  </h2>
  <p className="mt-2 text-slate-600">
  Role-based operational dashboard for {user.role}
  </p>

  <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-4">
  {[
  ['Tenants', '0'],
  ['Landlords', '0'],
  ['Properties', '0'],
  ['Pending Verification', '0'],
  ].map(([label, value]) => (
  <div
  key={label}
  className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200" > <div className="text-slate-500">{label}</div>
  <div className="mt-4 text-5xl font-black text-[#1737a8]">
  {value}
  </div>
  </div>
  ))}
  </div>

  <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
  <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
  <h3 className="text-2xl font-black text-[#14245c]">
  Current Role Access
  </h3>
  <p className="mt-4 text-slate-600">
  This dashboard is controlled by user role.
  </p>
  <div className="mt-6 rounded-2xl bg-blue-50 p-5">
  <div className="font-black">Active Role: {user.role}</div>
  <div className="mt-2 text-sm text-slate-600">
  Visible Menus: {menuItems.length}
  </div>
  </div>
  </div>

  <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
  <h3 className="text-2xl font-black text-[#14245c]">
  Demo Workflow
  </h3>

  <ol className="mt-5 space-y-4 font-semibold text-slate-700">
  <li>1. Register property with GIS coordinates</li>
  <li>2. Officer verifies property</li>
  <li>3. Unit becomes available for rent</li>
  <li>4. Tenant submits rental request</li>
  <li>5. Revenue/payment is recorded</li>
  <li>6. Occupancy becomes active</li>
  </ol>
  </div>
  </div>
  </section>
  </div>
  </main>
  );
}