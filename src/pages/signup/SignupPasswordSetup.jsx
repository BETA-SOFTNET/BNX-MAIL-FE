import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSignup } from '../../context/SignupContext';
import { authAPI, emailAPI } from '../../services/api';
import { MdVisibility, MdVisibilityOff, MdCheck, MdClose } from 'react-icons/md';
import toast from 'react-hot-toast';


const SignupPasswordSetup = () => {
    const navigate = useNavigate();
    const { formData, updateFormData } = useSignup();
    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({
        password: '',
        confirmPassword: '',
        general: ''
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const password = formData.password || '';
    const confirmPassword = formData.confirmPassword || '';

    const passwordRules = [
        { key: 'length', label: 'Minimum 8 characters', met: password.length >= 8 },
        { key: 'uppercase', label: 'At least one uppercase letter', met: /[A-Z]/.test(password) },
        { key: 'lowercase', label: 'At least one lowercase letter', met: /[a-z]/.test(password) },
        { key: 'number', label: 'At least one number', met: /[0-9]/.test(password) },
        { key: 'special', label: 'At least one special character', met: /[^A-Za-z0-9\s]/.test(password) },
        { key: 'noSpaces', label: 'No spaces', met: password.length > 0 && !/\s/.test(password) },
    ];

    const allPasswordRulesMet = passwordRules.every((rule) => rule.met);
    const positiveMetCount = passwordRules
        .filter((rule) => rule.key !== 'noSpaces' && rule.met)
        .length;
    const hasSpaces = /\s/.test(password);

    const strengthInfo = (() => {
        if (!password) {
            return { label: '', bars: 0, textClass: '', barClass: '' };
        }
        if (hasSpaces || positiveMetCount <= 2) {
            return {
                label: 'Weak',
                bars: 1,
                textClass: 'text-red-600 dark:text-red-400',
                barClass: 'bg-red-500',
            };
        }
        if (positiveMetCount <= 4) {
            return {
                label: 'Medium',
                bars: 2,
                textClass: 'text-amber-600 dark:text-amber-400',
                barClass: 'bg-amber-500',
            };
        }
        if (password.length >= 12) {
            return {
                label: 'Very Strong',
                bars: 4,
                textClass: 'text-emerald-600 dark:text-emerald-400',
                barClass: 'bg-emerald-600',
            };
        }
        return {
            label: 'Strong',
            bars: 3,
            textClass: 'text-blue-600 dark:text-blue-400',
            barClass: 'bg-blue-500',
        };
    })();

    const hasConfirmInput = confirmPassword.length > 0;
    const passwordsMatch = Boolean(password && hasConfirmInput && password === confirmPassword);
    const passwordsMismatch = Boolean(hasConfirmInput && password !== confirmPassword);
    const canSubmit = allPasswordRulesMet && passwordsMatch && !loading;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFieldErrors({ password: '', confirmPassword: '', general: '' });

        const errors = {};
        if (!allPasswordRulesMet) {
            errors.password = 'Please satisfy all password requirements';
        }
        if (!passwordsMatch) {
            errors.confirmPassword = 'Passwords do not match';
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(prev => ({ ...prev, ...errors }));
            return;
        }

        setLoading(true);
        try {
            const cleanUsername = (formData.username || '').trim().toLowerCase();
            if (!cleanUsername) {
                throw new Error('Username is required');
            }

            // 1. Build Register Payload
            let payload = {
                mode: formData.accountType === 'CHILD' ? 'PERSONAL' : formData.accountType,
                username: cleanUsername,
                password: formData.password,
                phoneNumber: formData.recoveryPhone || formData.mobileNumber || null,
            };

            if (formData.accountType === 'PERSONAL' || formData.accountType === 'CHILD') {
                payload = {
                    ...payload,
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    dob: formData.dob,
                    parentEmail: formData.parentEmail || null,
                };
            } else {
                payload = {
                    ...payload,
                    businessName: formData.businessName,
                    businessType: formData.businessType,
                    businessFlow: formData.businessFlow,
                    cin: formData.cin,
                    gstin: formData.gstin,
                    registrationNumber: formData.registrationNumber, // Fallback if needed
                    ownerFirstName: formData.ownerFirstName,
                    ownerLastName: formData.ownerLastName,
                };
            }

            // 2. Call Auth Register
            const registerRes = await authAPI.register(payload);
            const tempToken = registerRes.data?.data?.tempToken;

            if (registerRes.data?.success === false || !tempToken) {
                throw new Error(registerRes.data?.message || "Registration failed to return a temporary token");
            }

            // 3. Create the email mailbox with the tempToken for ALL account types
            const emailRes = await emailAPI.createEmail({
                emailName: cleanUsername,
                password: formData.password,
            }, tempToken);

            if (emailRes?.data?.success === false) {
                throw new Error(emailRes?.data?.message || "Failed to create mailbox");
            }

            toast.success('Account created successfully! Please log in.');
            navigate('/login');

        } catch (err) {
            console.error("Registration error:", err?.response?.data?.message || err?.message || 'Registration failed');
            const errMsg = err.response?.data?.message || err.message || 'Registration failed';
            const lower = errMsg.toLowerCase();

            if (lower.includes('username') || lower.includes('handle') || lower.includes('email name')) {
                toast.error(errMsg);
                navigate('/signup/mail', { state: { usernameError: errMsg } });
                return;
            }

            if (
                lower.includes('phone') || 
                lower.includes('mobile') || 
                (lower.includes('already') && (lower.includes('number') || lower.includes('contact')))
            ) {
                const dupMsg = 'This mobile number is already registered. Please use another number';
                toast.error(dupMsg);
                navigate('/signup/mobile-verify', { state: { mobileError: dupMsg } });
                return;
            }

            if (lower.includes('password')) {
                setFieldErrors(prev => ({ ...prev, password: errMsg }));
                return;
            }

            setFieldErrors(prev => ({ ...prev, general: errMsg }));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="animate-fade-in space-y-6">
            <div className="text-center">
                <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100">
                    Secure your account
                </h3>
                <p className="text-sm text-gray-500 dark:text-slate-400 mt-2">
                    Set a strong password for your new account.
                </p>
            </div>

            {fieldErrors.general && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-xl text-sm font-medium">
                    {fieldErrors.general}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1">
                        Password
                    </label>
                    <div className="relative flex items-center">
                        <input
                            type={showPassword ? "text" : "password"}
                            value={formData.password}
                            onChange={(e) => {
                                setFieldErrors(prev => ({ ...prev, password: '', general: '' }));
                                updateFormData({ password: e.target.value });
                            }}
                            required
                            className={`w-full px-4 py-3 pr-12 bg-gray-50 dark:bg-slate-700 border ${
                                fieldErrors.password ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200 dark:border-slate-600 focus:ring-2 focus:ring-indigo-500'
                            } rounded-xl outline-none dark:text-white transition-all`}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer rounded-lg focus:outline-none"
                            title={showPassword ? "Hide password" : "Show password"}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                            {showPassword ? <MdVisibilityOff size={20} /> : <MdVisibility size={20} />}
                        </button>
                    </div>
                    {fieldErrors.password && (
                        <p className="text-red-600 dark:text-red-400 text-xs font-medium mt-1.5 flex items-center gap-1">
                            {fieldErrors.password}
                        </p>
                    )}

                    {password.length > 0 && (
                        <div className="mt-2.5 space-y-2">
                            {/* Live Password Strength Indicator */}
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-gray-500 dark:text-slate-400">Password strength</span>
                                    <span className={`font-semibold ${strengthInfo.textClass}`}>{strengthInfo.label}</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                    {[1, 2, 3, 4].map((step) => (
                                        <div
                                            key={step}
                                            className={`h-1.5 rounded-full transition-colors ${
                                                step <= strengthInfo.bars
                                                    ? strengthInfo.barClass
                                                    : 'bg-gray-200 dark:bg-slate-600'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>

                            {/* Live Password Requirements Checklist */}
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                {passwordRules.map((rule) => (
                                    <li
                                        key={rule.key}
                                        className={`flex items-center gap-1.5 text-xs font-medium ${
                                            rule.met
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-red-500 dark:text-red-400'
                                        }`}
                                    >
                                        {rule.met ? (
                                            <MdCheck size={14} className="shrink-0" />
                                        ) : (
                                            <MdClose size={14} className="shrink-0" />
                                        )}
                                        <span>{rule.label}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
                
                <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1">
                        Confirm Password
                    </label>
                    <div className="relative flex items-center">
                        <input
                            type={showConfirmPassword ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => {
                                setFieldErrors(prev => ({ ...prev, confirmPassword: '', general: '' }));
                                updateFormData({ confirmPassword: e.target.value });
                            }}
                            required
                            className={`w-full px-4 py-3 pr-12 bg-gray-50 dark:bg-slate-700 border ${
                                fieldErrors.confirmPassword || passwordsMismatch
                                    ? 'border-red-500 ring-1 ring-red-500'
                                    : passwordsMatch
                                    ? 'border-emerald-500 ring-1 ring-emerald-500'
                                    : 'border-gray-200 dark:border-slate-600 focus:ring-2 focus:ring-indigo-500'
                            } rounded-xl outline-none dark:text-white transition-all`}
                        />
                        <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute right-3 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer rounded-lg focus:outline-none"
                            title={showConfirmPassword ? "Hide password" : "Show password"}
                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                        >
                            {showConfirmPassword ? <MdVisibilityOff size={20} /> : <MdVisibility size={20} />}
                        </button>
                    </div>
                    {(fieldErrors.confirmPassword || passwordsMismatch) && (
                        <p className="text-red-600 dark:text-red-400 text-xs font-medium mt-1.5 flex items-center gap-1">
                            <MdClose size={14} className="shrink-0" />
                            <span>{fieldErrors.confirmPassword || 'Passwords do not match'}</span>
                        </p>
                    )}
                    {!fieldErrors.confirmPassword && passwordsMatch && (
                        <p className="text-emerald-600 dark:text-emerald-400 text-xs font-medium mt-1.5 flex items-center gap-1">
                            <MdCheck size={14} className="shrink-0" />
                            <span>Passwords match</span>
                        </p>
                    )}
                </div>

                <div className="pt-4 flex justify-between">
                    <button
                        type="button"
                        onClick={() => navigate('/signup/mobile-verify')}
                        className="px-6 py-3 text-sm font-bold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
                    >
                        Back
                    </button>
                    <button
                        type="submit"
                        disabled={!canSubmit}
                        className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-lg"
                    >
                        {loading ? 'Creating Account...' : 'Complete Setup'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default SignupPasswordSetup;
