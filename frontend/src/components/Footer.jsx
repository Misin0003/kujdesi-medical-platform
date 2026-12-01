import React from "react";
import { assets } from "../assets/assets";

const Footer = () => {
  return (
    <div className="md:mx-10">
      <div className="flex flex-col sm:grid grid-cols-[3fr_1fr_1fr] gap-14 my-10 mt-40 text-sm">
        <div>
          <img className="mb-5 w-40" src={assets.logo} alt="" />
          <p className="w-full md:w-2/3 text-gray-600 leading-6">
            Kujdesi është platformë për menaxhimin e termineve
            mjekësore, e cila u mundëson pacientëve të rezervojnë termine lehtë
            dhe shpejt, ndërsa mjekëve të organizojnë oraret e tyre në mënyrë
            efikase.
          </p>
        </div>

        <div>
          <p className="text-xl font-medium mb-5">KOMPANIA</p>
          <ul className="flex flex-col gap-2 text-gray-600">
            <li>Ballina</li>
            <li>Rreth nesh</li>
            <li>Dërgesa</li>
            <li>Politika e privatësisë</li>
          </ul>
        </div>

        <div>
          <p className="text-xl font-medium mb-5">NA KONTAKTONI</p>
          <ul className="flex flex-col gap-2 text-gray-600">
            <li><a href="tel:+38344948298" className="hover:text-primary">044948298</a></li>
            <li><a href="mailto:misinhalilaj@gmail.com" className="hover:text-primary">misinhalilaj@gmail.com</a></li>
          </ul>
        </div>
      </div>

      <div>
        <hr />
        <p className="py-5 text-sm text-center">
          © 2026 Kujdesi – Të gjitha të drejtat e rezervuara.
        </p>
      </div>
    </div>
  );
};

export default Footer;
