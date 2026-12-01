import React, { useContext, useEffect, useState } from "react";
import { AppContext } from "../context/AppContext";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";

const Login = () => {
  const [state, setState] = useState("Login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const navigate = useNavigate();
  const { backendUrl, token, setToken } = useContext(AppContext);

  const onSubmitHandler = async (event) => {
    event.preventDefault();

    try {
      const endpoint = state === "Sign Up" ? "/api/user/register" : "/api/user/login";
      const payload = state === "Sign Up" ? { name, email, password } : { email, password };
      const { data } = await axios.post(backendUrl + endpoint, payload);
      if (data.success) {
        localStorage.setItem("token", data.token);
        setToken(data.token);
      } else {
        toast.error(data.message || "Kërkesa nuk u krye. Ju lutemi provoni përsëri.");
      }
    } catch {
      toast.error("Nuk mund të lidhemi me serverin. Kontrolloni lidhjen dhe provoni përsëri.");
    }
  };

  useEffect(() => {
    if (token) {
      navigate("/");
    }
  }, [token, navigate]);

  return (
    <form onSubmit={onSubmitHandler} className="min-h-[80vh] flex items-center">
      <div className="flex flex-col gap-3 m-auto items-start p-8 min-w-[340px] sm:min-w-96 border rounded-xl text-[#5E5E5E] text-sm shadow-lg">
        <p className="text-2xl font-semibold">
          {state === "Sign Up" ? "Krijo Llogari" : "Kyçu"}
        </p>

        <p>
          Ju lutem {state === "Sign Up" ? "regjistrohuni" : "kyçuni"} për të
          rezervuar termin
        </p>

        {state === "Sign Up" ? (
          <div className="w-full ">
            <p>Emri i plotë</p>
            <input
              onChange={(e) => setName(e.target.value)}
              value={name}
              className="border border-[#DADADA] rounded w-full p-2 mt-1"
              type="text"
              required
            />
          </div>
        ) : null}

        <div className="w-full ">
          <p>Adresa e emailit</p>
          <input
            onChange={(e) => setEmail(e.target.value)}
            value={email}
            className="border border-[#DADADA] rounded w-full p-2 mt-1"
            type="email"
            required
          />
        </div>

        <div className="w-full ">
          <p>Fjalëkalimi</p>
          <input
            onChange={(e) => setPassword(e.target.value)}
            value={password}
            className="border border-[#DADADA] rounded w-full p-2 mt-1"
            type="password"
            required
          />
        </div>

        <button className="bg-primary text-white w-full py-2 my-2 rounded-md text-base">
          {state === "Sign Up" ? "Krijo llogari" : "Kyçu"}
        </button>

        {state === "Sign Up" ? (
          <p>
            Keni tashmë një llogari?{" "}
            <span
              onClick={() => setState("Login")}
              className="text-primary underline cursor-pointer"
            >
              Kyçuni këtu
            </span>
          </p>
        ) : (
          <p>
            Krijoni një llogari të re?{" "}
            <span
              onClick={() => setState("Sign Up")}
              className="text-primary underline cursor-pointer"
            >
              Klikoni këtu
            </span>
          </p>
        )}
      </div>
    </form>
  );
};

export default Login;
