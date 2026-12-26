import {
  computeEffectiveYearOfStudy,
  getCurrentAcademicStartYear,
  type UserPublicDto,
} from "@iot-club/shared";
import type { IUser } from "../../db/models/user.model.js";

export interface RequestMeta {
  requestId: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export interface AuthTokenBundle {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: UserPublicDto;
}

export function toUserPublicDto(user: IUser): UserPublicDto {
  const effectiveYearOfStudy =
    user.yearOfStudy !== undefined
      ? computeEffectiveYearOfStudy(
          user.yearOfStudy,
          user.yearOfStudyAcademicYear ??
            getCurrentAcademicStartYear(user.createdAt),
        )
      : undefined;

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    ...(user.enrollmentNumber
      ? { enrollmentNumber: user.enrollmentNumber }
      : {}),
    role: user.role,
    status: user.status,
    ...(user.suspensionReason
      ? { suspensionReason: user.suspensionReason }
      : {}),
    ...(user.avatar?.url && user.avatar.publicId
      ? { avatar: { url: user.avatar.url, publicId: user.avatar.publicId } }
      : {}),
    ...(user.bio ? { bio: user.bio } : {}),
    ...(user.department ? { department: user.department } : {}),
    ...(effectiveYearOfStudy !== undefined
      ? { yearOfStudy: effectiveYearOfStudy }
      : {}),
    ...(user.track ? { track: user.track } : {}),
    ...(user.focusArea ? { focusArea: user.focusArea } : {}),
    ...(user.graduationYear !== undefined
      ? { graduationYear: user.graduationYear }
      : {}),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
