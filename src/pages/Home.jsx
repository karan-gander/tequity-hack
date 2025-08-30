import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Label, Progress, Row, Section } from "../ui";
import Tesseract from "tesseract.js";

// --- Small UI helpers (you can replace with shadcn/ui later) ---
// (Your existing UI helper components)

// --- Utilities ---
const LOCAL_KEY = "onboarding_mvp_state_v1";

function saveToLocalStorage(state) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {}
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearLocal() {
  try { localStorage.removeItem(LOCAL_KEY); } catch {}
}

function parseFromOCRText(text) {
  const lines = text.split(/\n|\r/).map((l) => l.trim()).filter(Boolean);
  const full = lines.join(" ");
  let name = "";
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const m = lines[i].match(/([A-Z][a-zA-Z']+)\s+([A-Z][a-zA-Z']+)/);
    if (m) { name = `${m[1]} ${m[2]}`; break; }
  }
  let dob = "";
  let dobMatch = full.match(/(19|20)\d{2}[-\/\.](0?[1-9]|1[0-2])[-\/\.]((0?[1-9])|([12]\d)|3[01])/);
  if (!dobMatch) {
    const alt = full.match(/((0?[1-9])|([12]\d)|3[01])[-\/\.](0?[1-9]|1[0-2])[-\/\.]((19|20)\d{2})/);
    if (alt) {
      const [d, m, y] = [alt[1], alt[4], alt[5]];
      const yyyy = y;
      const mm = String(m).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      dob = `${yyyy}-${mm}-${dd}`;
    }
  } else {
    const y = dobMatch[0].slice(0, 4);
    const rest = dobMatch[0].slice(5).replace(/[\.\/]/g, "-");
    const [m, d] = rest.split("-");
    const mm = String(m).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    dob = `${y}-${mm}-${dd}`;
  }
  let insuranceId = "";
  const pol = full.match(/(Policy|ID|Ins(?:urance)?\s*No\.?|Member\s*ID)[:\s#-]*([A-Z0-9-]{5,})/i);
  if (pol) insuranceId = pol[2];
  let phone = "";
  const ph = full.match(/(\+?\d[\d\s-]{7,}\d)/);
  if (ph) phone = ph[1].replace(/\s+/g, "");
  return { name, dob, insuranceId, phone, raw: text };
}

function splitName(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return { given: "", family: "" };
  if (parts.length === 1) return { given: parts[0], family: "" };
  return { given: parts.slice(0, -1).join(" "), family: parts.slice(-1)[0] };
}

function isValidDateYYYYMMDD(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s);
  const [y, m, day] = s.split("-").map(Number);
  return d instanceof Date && !isNaN(d.valueOf()) && d.getUTCFullYear() === y && d.getUTCMonth() + 1 === m && d.getUTCDate() === day;
}

function buildFHIRPatient(payload) {
  const {
    firstName, lastName, dob, phone, addressLine1, city, state, postalCode, country, insuranceId
  } = payload;
  return {
    resourceType: "Patient",
    id: payload.patientId || Math.random().toString(36).slice(2),
    name: [{ given: [firstName || ""], family: lastName || "" }],
    telecom: phone ? [{ system: "phone", value: phone }] : [],
    address: [{
      line: [addressLine1 || ""],
      city: city || "",
      state: state || "",
      postalCode: postalCode || "",
      country: country || ""
    }],
    identifier: insuranceId ? [{ system: "Insurance", value: insuranceId }] : [],
    birthDate: dob || undefined
  };
}

// --- Main Component ---
export function HealthtechOnboardingMVP() {
  const [step, setStep] = useState(0);
  const [idCardImage, setIdCardImage] = useState(null); // Separate state for ID card
  const [addressProofImage, setAddressProofImage] = useState(null); // Separate state for address proof
  const [ocrStatus, setOcrStatus] = useState("idle");
  const [ocrText, setOcrText] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentName, setConsentName] = useState("");
  const [consentAt, setConsentAt] = useState(null);
  const [submitStatus, setSubmitStatus] = useState("idle");
  const [adminOpen, setAdminOpen] = useState(false);
  const startedAtRef = useRef(Date.now());
  const [metrics, setMetrics] = useState({ durations: [0, 0, 0, 0] });

  // Patient form state
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    dob: "",
    phone: "",
    addressLine1: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
    insuranceId: "",
    patientId: ""
  });

  // Load resume from local storage
  useEffect(() => {
    const saved = loadFromLocalStorage();
    if (saved) {
      setStep(saved.step || 0);
      setIdCardImage(saved.idCardImage || null);
      setAddressProofImage(saved.addressProofImage || null);
      setOcrText(saved.ocrText || "");
      setOcrStatus(saved.ocrStatus || "idle");
      setConsentAccepted(!!saved.consentAccepted);
      setConsentName(saved.consentName || "");
      setConsentAt(saved.consentAt || null);
      setSubmitStatus(saved.submitStatus || "idle");
      setMetrics(saved.metrics || { durations: [0, 0, 0, 0] });
      setForm({ ...form, ...(saved.form || {}) });
    }
    setSpeechSupported(typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition));
  }, []);

  // Persist state to local storage
  useEffect(() => {
    saveToLocalStorage({ step, idCardImage, addressProofImage, ocrText, ocrStatus, consentAccepted, consentName, consentAt, submitStatus, form, metrics });
  }, [step, idCardImage, addressProofImage, ocrText, ocrStatus, consentAccepted, consentName, consentAt, submitStatus, form, metrics]);

  const progress = useMemo(() => {
    return [15, 50, 80, 100][step] || 0;
  }, [step]);

  // Main API call function to handle both images
  async function handleBothImages() {
    console.log("frontend");
    if (!idCardImage || !addressProofImage) {
      alert("Please upload both ID card and address proof images.");
      return;
    }

    setOcrStatus("running");
    setOcrText("");

    try {
      const formData = new FormData();
      formData.append('idCard', idCardImage);
      formData.append('addressProof', addressProofImage);

      const response = await fetch('http://localhost:3001/api/parse-aadhar', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.statusText}`);
      }

      const parsedData = await response.json();
      console.log(parsedData);
      
      // Update the form state with the extracted data
      setForm(f => ({
        ...f,
        firstName: parsedData.full_name ? parsedData.full_name.split(' ')[0] : '',
        lastName: parsedData.full_name ? parsedData.full_name.split(' ').slice(1).join(' ') : '',
        dob: parsedData.date_of_birth || '',
        patientId: parsedData.aadhaar_number || '',
        addressLine1: parsedData.full_address || '',
        city: parsedData.city || '',
        state: parsedData.state || '',
        postalCode: parsedData.postal_code || '',
      }));

      setOcrStatus("done");
      next(); // Move to the next step after successful parsing

    } catch (e) {
      console.error(e);
      setOcrStatus("error");
    }
  }

  function next() {
    const now = Date.now();
    setMetrics((m) => {
      const copy = { ...m, durations: [...m.durations] };
      const idx = step;
      copy.durations[idx] = (copy.durations[idx] || 0) + (now - (startedAtRef.current || now));
      startedAtRef.current = now;
      return copy;
    });
    setStep((s) => Math.min(3, s + 1));
  }

  function prev() {
    setStep((s) => Math.max(0, s - 1));
  }

  function resetAll() {
    clearLocal();
    setStep(0);
    setIdCardImage(null);
    setAddressProofImage(null);
    setOcrText("");
    setOcrStatus("idle");
    setConsentAccepted(false);
    setConsentName("");
    setConsentAt(null);
    setSubmitStatus("idle");
    setForm({
      firstName: "",
      lastName: "",
      dob: "",
      phone: "",
      addressLine1: "",
      city: "",
      state: "",
      postalCode: "",
      country: "India",
      insuranceId: "",
      patientId: ""
    });
    setMetrics({ durations: [0, 0, 0, 0] });
    startedAtRef.current = Date.now();
  }

  // Validation
  const errors = useMemo(() => {
    const e = {};
    if (step >= 1) {
      if (!form.firstName) e.firstName = "First name required";
      if (!form.lastName) e.lastName = "Last name required";
      if (!form.dob || !isValidDateYYYYMMDD(form.dob)) e.dob = "Use YYYY-MM-DD";
      if (!form.phone || form.phone.replace(/\D/g, "").length < 8) e.phone = "Phone invalid";
      if (!form.addressLine1) e.addressLine1 = "Address required";
      if (!form.city) e.city = "City required";
      if (!form.postalCode) e.postalCode = "Postal code required";
    }
    if (step >= 2) {
      if (!consentAccepted) e.consent = "Consent is required";
      if (!consentName) e.consentName = "Type your full name as signature";
    }
    return e;
  }, [step, form, consentAccepted, consentName]);

  const fhirPatient = useMemo(() => buildFHIRPatient(form), [form]);

  // Speech input for Address (optional)
  function startSpeechForAddress() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-US";
    rec.onresult = (ev) => {
      const transcript = Array.from(ev.results).map(r => r[0].transcript).join(" ");
      setForm((f) => ({ ...f, addressLine1: (f.addressLine1 ? f.addressLine1 + " " : "") + transcript }));
    };
    rec.start();
  }

  async function pushMock() {
    setSubmitStatus("pushing");
    // Simulate a network push
    await new Promise((r) => setTimeout(r, 1200));
    setSubmitStatus("success");
  }

  // --- UI ---
  return (
    <div className="min-h-screen dark bg-gray-50 text-gray-900 p-4 md:p-6">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Healthtech Onboarding – Patient MVP</h1>
            <p className="text-sm text-gray-600">Guided flow • OCR autofill • Digital consent • FHIR JSON export</p>
          </div>
        </header>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Progress</span>
            <span className="text-sm text-gray-600">{progress}%</span>
          </div>
          <Progress value={progress} />
        </div>

        {/* Step 0: Upload & OCR */}
        {step === 0 && (
          <Section title="Step 1 · Upload Documents">
            <p className="text-sm text-gray-600 mb-4">Upload a clear photo/scan of your ID card and a separate document for your address proof.</p>
            
            {/* ID Card Upload */}
            <div className="border-2 border-dashed rounded-2xl p-6 text-center bg-gray-50 mb-4">
              <h3 className="font-semibold text-lg">Upload ID Card</h3>
              <p className="text-sm text-gray-600 mb-2">e.g., Aadhaar card or PAN card</p>
              <input
                id="idCard"
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setIdCardImage(file);
                    // You might want to display a preview for this specific file
                  }
                }}
                className="hidden"
              />
              <Label htmlFor="idCard">Choose file</Label>
              <Button className="bg-indigo-600 text-white mt-2" onClick={() => document.getElementById("idCard").click()}>
                {idCardImage ? "Change File" : "Upload ID Card"}
              </Button>
              {idCardImage && (
                <div className="mt-4">
                  <img src={URL.createObjectURL(idCardImage)} alt="ID preview" className="mx-auto max-h-56 rounded-xl border" />
                </div>
              )}
            </div>

            {/* Address Proof Upload */}
            <div className="border-2 border-dashed rounded-2xl p-6 text-center bg-gray-50">
              <h3 className="font-semibold text-lg">Upload Address Proof</h3>
              <p className="text-sm text-gray-600 mb-2">e.g., Utility bill or bank statement</p>
              <input
                id="addressProof"
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setAddressProofImage(file);
                    // You might want to display a preview for this specific file
                  }
                }}
                className="hidden"
              />
              <Label htmlFor="addressProof">Choose file</Label>
              <Button className="bg-indigo-600 text-white mt-2" onClick={() => document.getElementById("addressProof").click()}>
                {addressProofImage ? "Change File" : "Upload Address Proof"}
              </Button>
              {addressProofImage && (
                <div className="mt-4">
                  <img src={URL.createObjectURL(addressProofImage)} alt="Address proof preview" className="mx-auto max-h-56 rounded-xl border" />
                </div>
              )}
            </div>

            <div className="mt-4 text-sm">
                Status: {ocrStatus === "idle" && "Waiting for uploads"}
                {ocrStatus === "running" && <span className="animate-pulse"> Extracting data…</span>}
                {ocrStatus === "done" && <span className="text-green-700"> Done ✓</span>}
                {ocrStatus === "error" && <span className="text-red-700"> Error – try a clearer image</span>}
            </div>

            <div className="flex justify-end mt-6">
              <Button
                className="bg-indigo-600 text-white"
                onClick={handleBothImages}
                disabled={!idCardImage || !addressProofImage || ocrStatus === 'running'}
              >
                Continue
              </Button>
            </div>
          </Section>
        )}

        {/* Step 1: Patient Details */}
        {step === 1 && (
          <Section title="Step 2 · Patient Details (Auto‑filled where possible)">
            <Row>
              <div>
                <Label htmlFor="firstName">First Name</Label>
                <Input id="firstName" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
                {errors.firstName && <p className="text-xs text-red-600 mt-1">{errors.firstName}</p>}
              </div>
              <div>
                <Label htmlFor="lastName">Last Name</Label>
                <Input id="lastName" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
                {errors.lastName && <p className="text-xs text-red-600 mt-1">{errors.lastName}</p>}
              </div>
            </Row>
            <Row>
              <div>
                <Label htmlFor="dob">Date of Birth (YYYY-MM-DD)</Label>
                <Input id="dob" placeholder="1990-05-20" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
                {errors.dob && <p className="text-xs text-red-600 mt-1">{errors.dob}</p>}
              </div>
              <div>
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" placeholder="+91-9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
              </div>
            </Row>
            <Row>
              <div className="md:col-span-2">
                <Label htmlFor="address">Address</Label>
                <div className="flex gap-2">
                  <Input id="address" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
                  <Button type="button" className="bg-gray-100 " onClick={startSpeechForAddress} disabled={!speechSupported}>
                    {speechSupported ? "🎤 Speak" : "🎤 N/A"}
                  </Button>
                </div>
                {errors.addressLine1 && <p className="text-xs text-red-600 mt-1">{errors.addressLine1}</p>}
              </div>
            </Row>
            <Row>
              <div>
                <Label htmlFor="city">City</Label>
                <Input id="city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city}</p>}
              </div>
              <div>
                <Label htmlFor="state">State</Label>
                <Input id="state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
            </Row>
            <Row>
              <div>
                <Label htmlFor="postal">Postal Code</Label>
                <Input id="postal" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
                {errors.postalCode && <p className="text-xs text-red-600 mt-1">{errors.postalCode}</p>}
              </div>
              <div>
                <Label htmlFor="country">Country</Label>
                <Input id="country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
              </div>
            </Row>
            <Row>
              <div>
                <Label htmlFor="pid">Patient ID (optional)</Label>
                <Input id="pid" value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} />
              </div>
            </Row>
            <div className="flex justify-between mt-6">
              <Button className=" bg-white border" onClick={prev}>Back</Button>
              <Button className="bg-indigo-600 text-white" onClick={next} disabled={Object.keys(errors).some(k => ["firstName", "lastName", "dob", "phone", "addressLine1", "city", "postalCode"].includes(k))}>Continue</Button>
            </div>
          </Section>
        )}

        {/* Step 2: Consent */}
        {step === 2 && (
          <Section title="Step 3 · Consent & Privacy">
            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-sm text-indigo-900">
              <p className="mb-2 font-medium">Plain-language summary:</p>
              <ul className="list-disc ml-5 space-y-1">
                <li>We collect only what is needed to register you for care (data minimization).</li>
                <li>Your data is encrypted at rest and in transit.</li>
                <li>You can withdraw consent at any time and request deletion.</li>
                <li>We store an audit trail (timestamp/IP) for compliance.</li>
              </ul>
            </div>
            <div className="mt-4">
              <label className="flex items-start gap-3">
                <input type="checkbox" className="mt-1" checked={consentAccepted} onChange={(e) => setConsentAccepted(e.target.checked)} />
                <span className="text-sm">I consent to the processing of my personal and health information for onboarding and care coordination in accordance with applicable laws (e.g., HIPAA/GDPR).</span>
              </label>
              {(!consentAccepted && errors.consent) && <p className="text-xs text-red-600 mt-1">{errors.consent}</p>}
            </div>
            <div className="mt-4">
              <Label htmlFor="sign">Type your full name as signature</Label>
              <Input id="sign" value={consentName} onChange={(e) => setConsentName(e.target.value)} placeholder="Full legal name" />
              {errors.consentName && <p className="text-xs text-red-600 mt-1">{errors.consentName}</p>}
            </div>
            <div className="flex justify-between mt-6">
              <Button className="bg-white border" onClick={prev}>Back</Button>
              <Button
                className="bg-indigo-600 text-white"
                onClick={() => { setConsentAt(new Date().toISOString()); next(); }}
                disabled={!consentAccepted || !consentName}
              >
                Continue
              </Button>
            </div>
          </Section>
        )}

        {/* Step 3: Review & Submit */}
        {step === 3 && (
          <Section title="Step 4 · Review & Submit">
            <div className="bg-green-50 border border-green-100 rounded-xl p-4 text-sm mb-4">
              <p className="font-medium">You are almost done. Review your details and submit.</p>
            </div>
            <div className="rounded-2xl border bg-gray-50 p-4 text-sm">
              <p className="font-semibold mb-2">FHIR Patient JSON Preview</p>
              <pre className="whitespace-pre-wrap text-xs max-h-80 overflow-auto">{JSON.stringify({
                fhir: fhirPatient,
                consent: { name: consentName, accepted: consentAccepted, at: consentAt }
              }, null, 2)}</pre>
            </div>
            <div className="flex items-center gap-2 mt-4">
              <Button className="bg-white border" onClick={prev}>Back</Button>
              <Button
                className={`${submitStatus === 'success' ? 'bg-green-600' : 'bg-indigo-600'} text-white`}
                onClick={pushMock}
                disabled={submitStatus === 'pushing'}
              >
                {submitStatus === 'idle' && 'Push to Mock API'}
                {submitStatus === 'pushing' && 'Pushing…'}
                {submitStatus === 'success' && 'Pushed ✓'}
              </Button>
              <Button className="bg-gray-100" onClick={() => {
                const blob = new Blob([
                  JSON.stringify({ fhir: fhirPatient, consent: { name: consentName, accepted: consentAccepted, at: consentAt } }, null, 2)
                ], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `patient_${fhirPatient.id}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}>Download JSON</Button>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}