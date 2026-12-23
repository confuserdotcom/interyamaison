/**
 * The account with this e-mail, or null. The list comes in pages, newest first: a script that read only
 * the first 1,000 lost the seeded team once a well-used local database held more (CON-436).
 */
export async function findUser(svc, email) {
  for (let page = 1; ; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}
