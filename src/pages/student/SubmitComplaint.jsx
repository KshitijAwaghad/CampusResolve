import { useRef, useState } from "react";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Button from "../../components/ui/Button";
import { locationTypes } from "../../data/mockCategories";
import { useComplaints } from "../../context/ComplaintContext";
import { useAuth } from "../../context/AuthContext";
import { readValidatedImage } from "../../utils/fileValidation";

function SubmitComplaint() {
  const { addComplaint } = useComplaints();
  const { user, userName, userEmail } = useAuth();
  const fileInputRef = useRef(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    locationType: "Building",
    specificLocation: "",
    image: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const onField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setSuccess("");
    try {
      const dataUrl = await readValidatedImage(file);
      onField("image", dataUrl);
    } catch (err) {
      e.target.value = "";
      onField("image", "");
      setError(err.message || "Invalid image file.");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await addComplaint({
        ...form,
        createdBy: userName || "Student",
        createdByEmail: userEmail || "",
        createdByUserId: user?.id,
      });
      setForm({ title: "", description: "", locationType: "Building", specificLocation: "", image: "" });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setSuccess("Complaint submitted successfully! You can track its progress under My Complaints.");
    } catch (err) {
      setError(err.message || "Failed to submit complaint.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="max-w-3xl">
      <h2 className="page-title">Submit Complaint</h2>
      <p className="page-subtitle mt-1">Describe the issue and let Campus Resolve auto-analyze urgency.</p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <Input label="Complaint Title" maxLength={200} value={form.title} onChange={(e) => onField("title", e.target.value)} required />
        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Description</span>
          <textarea
            rows={4}
            maxLength={5000}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 dark:border-slate-700 dark:bg-slate-800"
            value={form.description}
            onChange={(e) => onField("description", e.target.value)}
            required
          />
        </label>
        <Select
          label="Location Type"
          value={form.locationType}
          onChange={(e) => onField("locationType", e.target.value)}
          options={locationTypes}
        />
        <Input
          label="Specific Location"
          maxLength={200}
          value={form.specificLocation}
          onChange={(e) => onField("specificLocation", e.target.value)}
          required
        />

        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Upload Photo (PNG, JPEG, WEBP, GIF up to 2 MB)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={onFile}
            className="block w-full text-sm"
          />
        </label>

        {form.image && (
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <img src={form.image} alt="preview" className="max-h-48 rounded-lg object-cover" />
            <Button
              type="button"
              variant="danger"
              className="mt-2"
              onClick={() => {
                onField("image", "");
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            >
              Remove Image
            </Button>
          </div>
        )}
        {error && (
          <p className="rounded-xl border border-rose-300 bg-rose-100/80 p-3 text-sm font-semibold text-rose-600 dark:border-rose-900 dark:bg-rose-900/30">
            {error}
          </p>
        )}
        {success && (
          <p className="rounded-xl border border-emerald-300 bg-emerald-100/80 p-3 text-sm font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
            {success}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit Complaint"}
        </Button>
      </form>
    </Card>
  );
}

export default SubmitComplaint;
