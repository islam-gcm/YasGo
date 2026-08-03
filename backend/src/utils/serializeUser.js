const serializeUser = (user, driverApprovalStatus) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  avatarFileId: user.avatarFile?.toString() ?? null,
  avatarUrl: user.avatarFile ? `/api/v1/uploads/${user.avatarFile}` : null,
  role: user.role,
  status: user.status,
  isOnline: user.role === "driver" ? Boolean(user.isOnline) : null,
  availabilityChangedAt:
    user.role === "driver" ? (user.availabilityChangedAt ?? null) : null,
  driverApprovalStatus:
    user.role === "driver" ? (driverApprovalStatus ?? "not_submitted") : null,
  averageRating: user.averageRating,
  completedDeliveries: user.completedDeliveries,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

module.exports = { serializeUser };
