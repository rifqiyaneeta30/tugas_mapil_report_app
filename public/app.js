const form = document.querySelector("#report-form");
const titleInput = document.querySelector("#title");
const contentInput = document.querySelector("#content");
const submitButton = document.querySelector("#submit-button");
const loadingMessage = document.querySelector("#loading-message");
const reportsContainer = document.querySelector("#reports");

async function api(url, options) {
  const response = await fetch(url, options);
  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || "Permintaan gagal");
  }
  return json;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderPosts(posts) {
  reportsContainer.replaceChildren();
  if (posts.length === 0) {
    const empty = createElement("p", "", "Belum ada data laporan atau database masih kosong.");
    empty.style.fontStyle = "italic";
    empty.style.opacity = "0.7";
    reportsContainer.appendChild(empty);
    return;
  }

  posts.forEach((post) => {
    const card = createElement("article", "report-card");
    const title = createElement("h3", "", post.title);
    const content = createElement("p", "", post.content);
    const date = createElement("small", "", new Date(post.created_at).toLocaleString("id-ID"));
    card.append(title, content, date);

    const actions = createElement("div", "report-actions");
    const editButton = createElement("button", "", "Edit");
    editButton.type = "button";
    const deleteButton = createElement("button", "delete-button", "Hapus");
    deleteButton.type = "button";

    editButton.addEventListener("click", () => showEditForm(card, post));
    deleteButton.addEventListener("click", () => deletePost(post.id, deleteButton));

    actions.append(editButton, deleteButton);
    card.appendChild(actions);
    reportsContainer.appendChild(card);
  });
}

async function loadPosts() {
  loadingMessage.hidden = false;
  try {
    const json = await api("/api/posts");
    loadingMessage.hidden = true;
    renderPosts(json.data);
  } catch (error) {
    console.error(error);
    loadingMessage.textContent = "Gagal memuat laporan: " + error.message;
  }
}

function showEditForm(card, post) {
  card.replaceChildren();
  const editForm = createElement("form", "edit-form");
  const titleInput = createElement("input");
  titleInput.type = "text";
  titleInput.value = post.title;
  titleInput.setAttribute("aria-label", "Judul laporan");
  const contentInput = createElement("textarea");
  contentInput.rows = 3;
  contentInput.value = post.content;
  contentInput.setAttribute("aria-label", "Isi laporan");
  const actions = createElement("div", "edit-form-actions");
  const saveButton = createElement("button", "", "Simpan");
  saveButton.type = "submit";
  const cancelButton = createElement("button", "cancel-button", "Batal");
  cancelButton.type = "button";

  cancelButton.addEventListener("click", loadPosts);
  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!titleInput.value.trim() || !contentInput.value.trim()) {
      alert("Judul dan isi laporan wajib diisi!");
      return;
    }
    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";
    try {
      await api("/api/posts?id=" + post.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: titleInput.value, content: contentInput.value }),
      });
      await loadPosts();
    } catch (error) {
      alert("Gagal mengubah laporan: " + error.message);
      saveButton.disabled = false;
      saveButton.textContent = "Simpan";
    }
  });

  actions.append(saveButton, cancelButton);
  editForm.append(titleInput, contentInput, actions);
  card.appendChild(editForm);
}

async function deletePost(postId, button) {
  if (!window.confirm("Yakin ingin menghapus laporan ini?")) return;
  button.disabled = true;
  button.textContent = "Menghapus...";
  try {
    await api("/api/posts?id=" + postId, { method: "DELETE" });
    await loadPosts();
  } catch (error) {
    alert("Gagal menghapus laporan: " + error.message);
    button.disabled = false;
    button.textContent = "Hapus";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  if (!title || !content) {
    alert("Judul dan isi laporan wajib diisi!");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Mengirim...";
  try {
    await api("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: 1, title, content }),
    });
    form.reset();
    await loadPosts();
  } catch (error) {
    alert("Gagal mengirim laporan: " + error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Kirim Laporan";
  }
});

loadPosts();
