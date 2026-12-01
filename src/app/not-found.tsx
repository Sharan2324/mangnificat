import Link from "next/link";

export default function NotFound() {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto my-8 max-w-xl rounded-2xl border border-[#D6B477] bg-[#FDF8EE] p-8 text-center text-[#2B151D] shadow-sm"
    >
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7A3E50]">
        Magnificat 2026
      </p>
      <h1
        id="not-found-heading"
        className="mt-2 text-3xl font-bold text-[#54182F]"
      >
        Page Not Found
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#4A2634]">
        The letter or page you are looking for is either not unlocked yet or does
        not exist.
      </p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#54182F] bg-[#54182F] px-5 py-2.5 text-sm font-semibold text-[#FDF8EE] hover:bg-[#6B1D3A]"
        >
          Return to Magnificat 2026
        </Link>
      </div>
    </section>
  );
}
