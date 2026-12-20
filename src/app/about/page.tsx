import Image from "next/image";
import Link from "next/link";
import FadeInSection from "@/components/ui/FadeInSection";
import ShadowCard from "@/components/ui/ShadowCard";
import CountUpStat from "@/components/ui/CountUpStat";

const reasons = [
  {
    icon: "👤",
    title: "সহজ অ্যাকাউন্ট",
    description: "Google, ইমেইল অথবা ফোনে একবার ব্যবহারযোগ্য কোড দিয়ে অ্যাকাউন্ট ব্যবহার করুন",
  },
  {
    icon: "💰",
    title: "স্বচ্ছ দাম",
    description: "কোনো লুকানো চার্জ নেই। যা দেখবেন, তাই দেবেন",
  },
  {
    icon: "🔒",
    title: "নিরাপদ পেমেন্ট",
    description: "bKash, Nagad ও কার্ডের মাধ্যমে নিরাপদে পেমেন্ট করুন",
  },
  {
    icon: "🇧🇩",
    title: "বাংলায় সহায়তা",
    description: "দিনরাত বাংলা ভাষায় সহায়তা পাবেন",
  },
  {
    icon: "💱",
    title: "আপনার মুদ্রায় দাম",
    description: "BDT, INR বা USD—পছন্দের মুদ্রায় মূল্য দেখুন",
  },
  {
    icon: "✅",
    title: "বিনামূল্যে বাতিলের সুবিধা",
    description: "নির্দিষ্ট সময়ের আগে বুকিং বাতিল করলে টাকা ফেরত",
  },
];

const stats = [
  { end: 700, suffix: "+", label: "হোটেল" },
  { end: 700, suffix: "+", label: "শহর ও জেলা" },
  { end: 50, suffix: "+", label: "সন্তুষ্ট গ্রাহক" },
  { end: 4.5, decimals: 1, suffix: "/৫", label: "গড় রেটিং" },
];

// TODO: Add more team members as team grows
const founderAvatar =
  "https://ui-avatars.com/api/?name=Rahid+Hasan+Rahi&size=256&background=1E40AF&color=fff&bold=true&font-size=0.33";

export default function AboutPage() {
  return (
    <div className="about-page">
      <section className="relative flex min-h-[60vh] items-center justify-center overflow-hidden shadow-card-elevated md:min-h-[70vh]">
        <Image
          src="https://images.unsplash.com/photo-1564507592333-c60657eea523?w=1600"
          alt="তাজমহল"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-5xl px-4 py-20 text-center">
          <h1 className="text-4xl font-bold text-white md:text-5xl">
            বাংলাদেশ থেকে ভারত ভ্রমণ এখন আরও সহজ
          </h1>
          <p className="mt-4 text-lg text-gray-100 md:text-xl">
          ৭০০+ হোটেল • সহজ বুকিং • দিনরাত বাংলা সহায়তা
          </p>
          <Link
            href="/hotels"
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-amber-400 px-8 py-3 font-semibold text-black transition-colors hover:bg-amber-500"
          >
            হোটেল খুঁজুন
          </Link>
        </div>
      </section>

      <FadeInSection direction="up">
        <section className="px-4 py-16">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 md:grid-cols-2">
            <Image
              src="https://images.unsplash.com/photo-1524492412937-b28074a5d7da?w=800"
              alt="ভারতের ঐতিহাসিক স্থাপত্য"
              width={800}
              height={600}
              sizes="(max-width: 768px) 100vw, 50vw"
              className="h-auto w-full rounded-xl shadow-card-elevated"
            />
            <ShadowCard className="p-8">
              <h2 className="mb-4 text-3xl font-bold text-blue-700">আমাদের গল্প</h2>
              <p className="mb-4 leading-relaxed text-gray-700">
                বাংলাদেশ থেকে ভারতে ভ্রমণ করতে গিয়ে আমরা দেখেছি — হোটেল বুকিং নিয়ে পর্যটকদের অনেক সমস্যায় পড়তে হয়। ভিন্ন মুদ্রা, অপরিচিত ভাষা, ঠকানোর ভয়, আর পেমেন্টের জটিলতা। অনেকেই জানে না কোন হোটেল বিশ্বাসযোগ্য।
              </p>
              <p className="leading-relaxed text-gray-700">
                এই সমস্যাগুলো সমাধান করতেই India Hotel BD-এর যাত্রা শুরু। আমরা চাই বাংলাদেশি পর্যটকরা যেন ঘরে বসেই নিশ্চিন্তে ভারতের হোটেল বুক করতে পারেন — বাংলায়, টাকায়, এবং নিরাপদে।
              </p>
            </ShadowCard>
          </div>
        </section>
      </FadeInSection>

      <FadeInSection direction="up" delay={0.1}>
        <section className="bg-gray-50 px-4 py-16">
          <div className="mx-auto max-w-6xl">
            <h2 className="mb-8 text-center text-3xl font-bold text-blue-700">
              কেন আমাদের বেছে নেবেন
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {reasons.map((reason, index) => (
                <FadeInSection key={reason.title} direction="up" delay={index * 0.05}>
                  <ShadowCard className="h-full p-6">
                    <span className="mb-3 block text-4xl" aria-hidden="true">
                      {reason.icon}
                    </span>
                    <h3 className="mb-2 text-lg font-semibold">{reason.title}</h3>
                    <p className="text-sm text-gray-600">{reason.description}</p>
                  </ShadowCard>
                </FadeInSection>
              ))}
            </div>
          </div>
        </section>
      </FadeInSection>

      <FadeInSection direction="up">
        <section className="bg-blue-700 px-4 py-12 shadow-card-elevated">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="text-center text-white">
                <p className="text-5xl font-bold text-white drop-shadow-sm">
                  <CountUpStat
                    end={stat.end}
                    suffix={stat.suffix}
                    decimals={stat.decimals}
                  />
                </p>
                <p className="mt-2 text-sm text-blue-100 md:text-base">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>
      </FadeInSection>

      <FadeInSection direction="up" delay={0.1}>
        <section className="bg-gray-50 px-4 py-16">
          <div className="mx-auto max-w-6xl">
            <h2 className="mb-8 text-center text-3xl font-bold text-blue-700">প্রতিষ্ঠাতা</h2>
            <ShadowCard className="mx-auto max-w-2xl p-8 text-center">
              <Image
                src={founderAvatar}
                alt="Rahid Hasan Rahi"
                width={128}
                height={128}
                className="mx-auto mb-4 h-32 w-32 rounded-full"
              />
              <h3 className="text-2xl font-bold text-blue-700">Rahid Hasan Rahi</h3>
              <p className="mt-1 text-base font-semibold text-emerald-700">
                India Hotel BD-এর প্রতিষ্ঠাতা ও প্রধান নির্বাহী
              </p>
              <p className="mt-1 text-sm text-gray-500">রাহিদ হাসান রাহি</p>
              <p className="mx-auto mt-5 max-w-xl leading-relaxed text-gray-700">
                রাহিদ হাসান রাহি একজন তরুণ উদ্যোক্তা, যিনি সুনামগঞ্জ থেকে শুরু করে গড়ে তুলেছেন বাংলাদেশের অন্যতম নির্ভরযোগ্য হোটেল বুকিং প্ল্যাটফর্ম। তার লক্ষ্য একটাই—বাংলাদেশি পর্যটকদের জন্য ভারত ভ্রমণকে করা সহজ, নিরাপদ ও স্বচ্ছ।
              </p>
              <blockquote className="mx-auto mt-6 max-w-xl rounded-xl border-l-4 border-amber-400 bg-gray-50 p-5 text-left">
                <span className="block text-4xl font-bold leading-none text-emerald-600" aria-hidden="true">
                  “
                </span>
                <p className="mt-2 text-base leading-relaxed text-gray-700">
                  আমরা শুধু হোটেল বুক করাই না—আমরা ভ্রমণকে সহজ করতে চাই। অ্যাকাউন্ট খোলা সহজ, প্রতিটি দাম স্বচ্ছ, আর প্রতিটি প্রশ্নের উত্তর বাংলায়। এটাই আমাদের পরিচয়।”
                </p>
                <cite className="mt-4 block text-sm font-semibold not-italic text-blue-700">
                  — রাহিদ হাসান রাহি
                </cite>
              </blockquote>
            </ShadowCard>
          </div>
        </section>
      </FadeInSection>

      <FadeInSection direction="up">
        <section className="px-4 py-16">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 md:grid-cols-[3fr_2fr]">
            <ShadowCard className="p-8">
              <h2 className="mb-6 text-2xl font-bold text-blue-700">যোগাযোগ করুন</h2>
              <div className="mb-4 flex items-start gap-3">
                <span className="text-2xl" aria-hidden="true">📞</span>
                <p className="text-gray-700">
                  ফোন/হোয়াটসঅ্যাপ:{" "}
                  <a className="break-all hover:underline" href="tel:+8801821771878">
                    +880 1821-771878
                  </a>
                </p>
              </div>
              <div className="mb-4 flex items-start gap-3">
                <span className="text-2xl" aria-hidden="true">📧</span>
                <p className="break-all text-gray-700">
                  ইমেইল:{" "}
                  <a className="hover:underline" href="mailto:rahidhsanrahi@gmail.com">
                    rahidhsanrahi@gmail.com
                  </a>
                </p>
              </div>
              <div className="mb-4 flex items-start gap-3">
                <span className="text-2xl" aria-hidden="true">🏢</span>
                <p className="text-gray-700">
                  অফিস: সুনামগঞ্জ জজ কোর্টের সামনে, সুনামগঞ্জ, বাংলাদেশ
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-2xl" aria-hidden="true">🕐</span>
                <p className="text-gray-700">সময়: শনি–বৃহস্পতি, সকাল ৯টা – রাত ৯টা</p>
              </div>
            </ShadowCard>
            <aside className="flex flex-col items-center justify-center rounded-xl bg-emerald-600 p-8 text-center text-white shadow-card-elevated">
              <h2 className="mb-3 text-2xl font-bold">দ্রুত সহায়তা?</h2>
              <p className="mb-6">হোয়াটসঅ্যাপে মেসেজ দিন — ৫ মিনিটে উত্তর পাবেন</p>
              <a
                href="https://wa.me/8801821771878"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-white px-6 py-3 font-semibold text-emerald-600 transition-colors hover:bg-gray-100"
              >
                💬 হোয়াটসঅ্যাপে মেসেজ করুন
              </a>
            </aside>
          </div>
        </section>
      </FadeInSection>

      <footer className="bg-gray-100 px-4 py-6 text-center">
        <p className="text-sm text-gray-600">© {new Date().getFullYear()} India Hotel BD. সর্বস্বত্ব সংরক্ষিত।</p>
        <p className="mt-2 text-sm text-gray-600">
          <a href="/privacy" className="text-blue-700 hover:underline">গোপনীয়তা নীতি</a>
          {" • "}
          <a href="/terms" className="text-blue-700 hover:underline">শর্তাবলী</a>
        </p>
      </footer>
    </div>
  );
}
