import React from "react";
import { assets } from "../assets/assets";

const Contact = () => {
  return (
    <div>
      <div className="text-center text-2xl pt-10 text-[#707070]">
        <p>
          NA <span className="text-gray-700 font-semibold">KONTAKTO</span>
        </p>
      </div>

      <div className="my-10 flex flex-col justify-center md:flex-row gap-10 mb-28 text-sm">
        <img
          className="w-full md:max-w-[360px]"
          src={assets.contact_image}
          alt=""
        />
        <div className="flex flex-col justify-center items-start gap-6">
          <p className="font-semibold text-lg text-gray-600">ZYRA JONË</p>
          <p className="text-gray-500">
            Prishtinë – Dardani
          </p>
          <p className="text-gray-500">
            Tel: <a href="tel:+38344948298" className="hover:text-primary">044948298</a> <br />
            Email: <a href="mailto:misinhalilaj@gmail.com" className="hover:text-primary">misinhalilaj@gmail.com</a>
          </p>

          <p className="font-semibold text-lg text-gray-600">
            KARRIERA NË KUJDESI
          </p>
          <p className="text-gray-500">
            Mësoni më shumë rreth ekipeve tona dhe vendeve të hapura të punës.
          </p>

          <button className="border border-black px-8 py-4 text-sm hover:bg-black hover:text-white transition-all duration-500">
            Shiko Vendete e Punës
          </button>
        </div>
      </div>
    </div>
  );
};

export default Contact;
