import React, { useEffect, useRef, useState } from 'react';
import useAchUpload from '../../../utils/useAchUpload';

export default function CheckCapture({ value, onChange, userId, existingUrl, hasExisting }) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    const [isExistingUrlBroken, setIsExistingUrlBroken] = useState(false);
    const fileRef = useRef(null);
    const upload = useAchUpload(userId);

    useEffect(() => {
        if (!value) setPreview(null);
    }, [value]);

    useEffect(() => {
        setIsExistingUrlBroken(false);
    }, [existingUrl]);

    useEffect(() => () => {
        if (preview) URL.revokeObjectURL(preview);
    }, [preview]);

    const handleUpload = async (file) => {
        if (!file) return;
        setError('');
        setUploading(true);
        try {
            const publicId = await upload('check', file);
            setPreview(URL.createObjectURL(file));
            onChange(publicId);
        } catch (err) {
            console.error('Check upload failed:', err?.message);
            const detail = err?.response?.data?.error?.message || err?.message || 'unknown error';
            setError(`Upload failed: ${detail}`);
        } finally {
            setUploading(false);
        }
    };

    const imageSrc = preview || (!isExistingUrlBroken && existingUrl) || null;
    const isOnFile = !!value || !!hasExisting;

    return (
        <div className="wjFormGroup">
            <label>Voided Check</label>

            {imageSrc ? (
                <div className="checkPreview">
                    <img
                        src={imageSrc}
                        width="240"
                        alt="Check"
                        onError={() => !preview && setIsExistingUrlBroken(true)}
                    />
                </div>
            ) : isOnFile ? (
                <p className="checkHint">A check is on file.</p>
            ) : (
                <p className="checkHint">Upload a photo of your check.</p>
            )}

            <div className="checkCaptureActions">
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => handleUpload(e.target.files[0])}
                />
                <button
                    type="button"
                    className="wjBtnSecondary"
                    onClick={() => fileRef.current && fileRef.current.click()}
                    disabled={uploading}
                >
                    {uploading ? 'Uploading…' : isOnFile ? 'Replace' : 'Upload'}
                </button>
            </div>

            {error && <p className="wjError">{error}</p>}
        </div>
    );
}
