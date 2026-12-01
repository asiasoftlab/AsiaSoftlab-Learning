"use client";
export default function MessagesPage() {

  return (
    <div className="flex flex-col gap-6 pb-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2">
             Messages
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">Communicate directly with your instructors and peers.</p>
        </div>
      </div>
      <div className="min-h-[calc(100vh-15rem)] flex flex-col items-center justify-center p-4 sm:p-8 rounded-2xl border border-slate-200/80 bg-white/60">
        <div className="relative z-5 flex flex-col items-center max-w-xl text-center bg-white p-6 sm:p-10 lg:p-12 rounded-xl shadow-sm border border-slate-100">
          <h2 className="text-xl sm:text-3xl font-bold text-slate-800 mb-3 sm:mb-4 tracking-tight">
            Messages Page Under Maintenance
          </h2>

          <p className="text-sm sm:text-base text-slate-500 leading-relaxed">
            We are currently upgrading the Messages page to bring you a premium real-time experience.
            Please check back later!
          </p>
        </div>
      </div>
    </div>
  );
}
