import React, { useEffect, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import useAchUpload from '../../../utils/useAchUpload';

export default function SignaturePad({ value, onChange, userId, existingUrl, hasExisting }) {
    const sigRef = useRef(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(!value && !hasExisting);
    const [empty, setEmpty] = useState(true);
    const [preview, setPreview] = useState(null);
    const [isExistingUrlBroken, setIsExistingUrlBroken] = useState(false);
    const upload = useAchUpload(userId);

    // The signature may load in asynchronously (e.g. on the check-in screen).
    // When an existing value arrives, collapse to the preview + Re-sign view.
    useEffect(() => {
        if (!value) setPreview(null);
        setEditing(!value && !hasExisting);
    }, [value, hasExisting]);

    useEffect(() => {
        setIsExistingUrlBroken(false);
    }, [existingUrl]);

    const clear = () => {
        if (sigRef.current) sigRef.current.clear();
        setEmpty(true);
    };

    const save = async () => {
        if (!sigRef.current || sigRef.current.isEmpty()) {
            setError('Please draw your signature first.');
            return;
        }
        setError('');
        setUploading(true);
        try {
            // Use getCanvas() rather than getTrimmedCanvas() — the alpha build's
            // trim-canvas import is broken ("trim_canvas... is not a function").
            const dataUrl = sigRef.current.getCanvas().toDataURL('image/png');
            const publicId = await upload('signature', dataUrl);
            setPreview(dataUrl);
            onChange(publicId);
            setEditing(false);
        } catch (err) {
            console.error('Signature upload failed:', err?.message);
            const detail = err?.response?.data?.error?.message || err?.message || 'unknown error';
            setError(`Upload failed: ${detail}`);
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="wjFormGroup signatureGroup">
            <label>Signature</label>

            {(value || hasExisting) && !editing ? (
                <div className="signaturePreview">
                    {preview || (existingUrl && !isExistingUrlBroken) ? (
                        <img
                            src={preview || existingUrl}
                            width="300"
                            alt="Signature"
                            onError={() => !preview && setIsExistingUrlBroken(true)}
                        />
                    ) : (
                        <p className="checkHint">A signature is on file.</p>
                    )}
                    <button
                        type="button"
                        className="wjBtnSecondary"
                        onClick={() => {
                            setEditing(true);
                            setEmpty(true);
                        }}
                    >
                        Re-sign
                    </button>
                </div>
            ) : (
                <>
                    <div className="signatureCanvasWrap">
                        <SignatureCanvas
                            ref={sigRef}
                            penColor="#0b2545"
                            onEnd={() => setEmpty(false)}
                            canvasProps={{ className: 'signatureCanvas' }}
                        />
                    </div>
                    <div className="checkCaptureActions">
                        <button type="button" className="wjBtnSecondary" onClick={clear} disabled={uploading}>
                            Clear
                        </button>
                        <button
                            type="button"
                            className="wjBtnPrimary"
                            onClick={save}
                            disabled={uploading || empty}
                        >
                            {uploading ? 'Saving…' : 'Save'}
                        </button>
                    </div>
                    {error && <p className="wjError">{error}</p>}
                </>
            )}
        </div>
    );
}
