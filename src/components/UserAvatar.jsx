import React, { useState, useEffect } from "react";
import { resolveProfilePictureUrl } from "../utils/accountUtils";
import {
  doesUserMatchEmail,
  getCachedAvatar,
  isAvatarUrlFailed,
  markAvatarUrlFailed,
} from "../utils/profileAvatarCache";

/**
 * Shared profile avatar renderer preserving container styling while
 * preferring the user's actual uploaded profile photo and falling back to
 * custom content (e.g. brand icon or initial) when unavailable or failed.
 */
const UserAvatar = ({
  email = "",
  name = "",
  avatarUrl,
  explicitlyResolved = false,
  currentUser = null,
  className = "",
  style = undefined,
  imgContainerClassName = "",
  imgClassName = "w-full h-full object-cover",
  fallbackClassName = "",
  fallbackStyle = undefined,
  fallbackContent = null,
}) => {
  const [failedUrl, setFailedUrl] = useState(null);

  const isCurrentUser = Boolean(
    currentUser &&
      email &&
      (doesUserMatchEmail(currentUser, email) ||
        (currentUser.email &&
          currentUser.email.trim().toLowerCase() === String(email).trim().toLowerCase()))
  );

  let rawAvatarUrl;
  if (isCurrentUser && currentUser.profilePictureUrl !== undefined) {
    rawAvatarUrl = currentUser.profilePictureUrl;
  } else if (typeof avatarUrl === "string" && avatarUrl.trim()) {
    rawAvatarUrl = avatarUrl;
  } else if (!explicitlyResolved && avatarUrl !== null) {
    const cached = getCachedAvatar(email);
    rawAvatarUrl = cached.found ? cached.avatarUrl : null;
  } else {
    rawAvatarUrl = null;
  }

  const resolvedUrl = resolveProfilePictureUrl(rawAvatarUrl);

  useEffect(() => {
    setFailedUrl(null);
  }, [email, resolvedUrl]);

  const showImage = Boolean(
    resolvedUrl &&
      failedUrl !== resolvedUrl &&
      !isAvatarUrlFailed(resolvedUrl)
  );

  if (showImage) {
    return (
      <div className={imgContainerClassName || className} style={style}>
        <img
          src={resolvedUrl}
          alt={name || email || "User"}
          onError={() => {
            markAvatarUrlFailed(resolvedUrl);
            setFailedUrl(resolvedUrl);
          }}
          className={imgClassName}
        />
      </div>
    );
  }

  return (
    <div className={fallbackClassName || className} style={fallbackStyle ?? style}>
      {fallbackContent}
    </div>
  );
};

export default UserAvatar;
