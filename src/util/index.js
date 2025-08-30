// Remove Tesseract import
// import Tesseract from "tesseract.js";

// ... Inside your HealthtechOnboardingMVP component ...

export async function handleImage(file) {
    if (!file) return;
  
    const url = URL.createObjectURL(file);
    setImage(url);
    setOcrStatus("running");
    setOcrText("");
  
    try {
      const formData = new FormData();
      formData.append('file', file);
  
      const response = await fetch('http://localhost:3001/api/parse-aadhar', {
        method: 'POST',
        body: formData,
      });
  
      if (!response.ok) {
        throw new Error(`Server error: ${response.statusText}`);
      }
  
      const parsed = await response.json();
  
      // Use the parsed data to update the form state
      setForm(f => ({
        ...f,
        firstName: parsed.name ? parsed.name.split(' ')[0] : '',
        lastName: parsed.name ? parsed.name.split(' ').slice(1).join(' ') : '',
        dob: parsed.dob || '',
        patientId: parsed.aadharNumber || '',
        // Note: No phone or address is returned from this Aadhar-specific parse
        phone: '', 
        addressLine1: '',
      }));
  
      setOcrStatus("done");
  
    } catch (e) {
      console.error(e);
      setOcrStatus("error");
    } finally {
      // Optionally, clean up the object URL
      // URL.revokeObjectURL(url);
    }
  }